from dotenv import load_dotenv
from pathlib import Path
ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

import os
import io
import re
import math
import logging
import bcrypt
import jwt
from datetime import datetime, timezone, timedelta, date
from typing import List, Optional, Literal
from zoneinfo import ZoneInfo
from bson import ObjectId
from openpyxl import Workbook

from fastapi import FastAPI, APIRouter, Depends, HTTPException, Request, Response, Query
from fastapi.responses import StreamingResponse
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field, EmailStr, ConfigDict

# ------- MongoDB -------
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

app = FastAPI(title="Break Point Admin API")
api = APIRouter(prefix="/api")

JWT_SECRET = os.environ['JWT_SECRET']
JWT_ALG = "HS256"

logger = logging.getLogger("breakpoint")
logging.basicConfig(level=logging.INFO)

# Activity constants
ACTIVITIES = {
    "pool": {"label": "Pool Table", "count": 1},
    "snooker": {"label": "Snooker Table", "count": 1},
    "foosball": {"label": "Foosball Table", "count": 1},
    "ps5": {"label": "PS5", "count": 2},
    "rc_crawler": {"label": "RC Crawler", "count": 5},
    "rc_drift": {"label": "RC Drift Car", "count": 6},
    "rc_construction": {"label": "RC Construction Vehicle", "count": 4},
}

# Default pricing seed for Team Sessions billing (editable afterwards via /api/pricing)
DEFAULT_PRICING = [
    {"key": "pool", "label": "Pool Table", "rate_type": "flat",
     "billing_unit_minutes": 60, "flat_price": 280.0},
    {"key": "snooker", "label": "Snooker", "rate_type": "flat",
     "billing_unit_minutes": 60, "flat_price": 320.0},
    {"key": "foosball", "label": "Foosball", "rate_type": "flat",
     "billing_unit_minutes": 60, "flat_price": 300.0},
    {"key": "ps5", "label": "PS5", "rate_type": "tiered_qty", "tier_pricing": "exact",
     "billing_unit_minutes": 60, "tiers": [
        {"min_qty": 1, "max_qty": 1, "price": 150.0},
        {"min_qty": 2, "max_qty": 2, "price": 300.0},
        {"min_qty": 3, "max_qty": 3, "price": 450.0},
        {"min_qty": 4, "max_qty": 4, "price": 500.0},
     ]},
    {"key": "rc_drift", "label": "RC Drift Cars", "rate_type": "tiered_qty", "tier_pricing": "per_unit",
     "billing_unit_minutes": 15, "tiers": [
        {"min_qty": 1, "max_qty": 1, "price": 150.0},
        {"min_qty": 2, "max_qty": 2, "price": 140.0},
        {"min_qty": 3, "max_qty": 3, "price": 133.33},
        {"min_qty": 4, "max_qty": None, "price": 125.0},
     ]},
    {"key": "rc_construction", "label": "RC Construction", "rate_type": "tiered_qty", "tier_pricing": "per_unit",
     "billing_unit_minutes": 15, "tiers": [
        {"min_qty": 1, "max_qty": 1, "price": 150.0},
        {"min_qty": 2, "max_qty": 2, "price": 140.0},
        {"min_qty": 3, "max_qty": 3, "price": 133.33},
        {"min_qty": 4, "max_qty": None, "price": 125.0},
     ]},
    {"key": "rc_crawler", "label": "RC Off-Road", "rate_type": "per_model",
     "billing_unit_minutes": 15, "models": [
        {"key": "bronco", "label": "Bronco", "price": 150.0},
        {"key": "mjx", "label": "MJX", "price": 150.0},
        {"key": "land_cruiser", "label": "Land Cruiser", "price": 140.0},
        {"key": "base_model", "label": "Base Model", "price": 125.0},
     ]},
]


# ------- Helpers -------
def hash_password(pw: str) -> str:
    return bcrypt.hashpw(pw.encode(), bcrypt.gensalt()).decode()


def verify_password(pw: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(pw.encode(), hashed.encode())
    except Exception:
        return False


def create_access_token(user_id: str, email: str) -> str:
    payload = {
        "sub": user_id,
        "email": email,
        "exp": datetime.now(timezone.utc) + timedelta(days=7),
        "type": "access",
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALG)


async def get_current_user(request: Request) -> dict:
    token = request.cookies.get("access_token")
    if not token:
        auth = request.headers.get("Authorization", "")
        if auth.startswith("Bearer "):
            token = auth[7:]
    if not token:
        raise HTTPException(401, "Not authenticated")
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALG])
        user = await db.users.find_one({"_id": ObjectId(payload["sub"])})
        if not user:
            raise HTTPException(401, "User not found")
        user["id"] = str(user["_id"])
        user.pop("_id", None)
        user.pop("password_hash", None)
        return user
    except jwt.ExpiredSignatureError:
        raise HTTPException(401, "Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(401, "Invalid token")


def to_iso(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).isoformat()


def serialize(doc: dict) -> dict:
    if not doc:
        return doc
    doc["id"] = str(doc.pop("_id"))
    return doc


# ------- Phone / Customer helpers -------
INDIAN_PHONE_RE = re.compile(r"^[6-9]\d{9}$")


def normalize_phone(raw: str) -> str:
    digits = re.sub(r"[^0-9]", "", raw or "")
    if digits.startswith("91") and len(digits) == 12:
        digits = digits[2:]
    elif digits.startswith("0") and len(digits) == 11:
        digits = digits[1:]
    if not INDIAN_PHONE_RE.match(digits):
        raise HTTPException(400, "Enter a valid 10-digit Indian mobile number")
    return digits


async def _record_visit(
    phone: str,
    name: str,
    email: Optional[str],
    revenue: float,
    activity_minutes: dict,
    visit_date: date,
    balance_delta: float = 0.0,
):
    now_iso = to_iso(datetime.now(timezone.utc))
    existing = await db.customers.find_one({"phone": phone})
    visit_iso = visit_date.isoformat()
    inc = {"total_revenue": revenue, "loyalty_points": math.floor(revenue / 100)}
    time_inc = {f"time_by_activity.{k}": v for k, v in activity_minutes.items() if v}
    inc.update(time_inc)
    if balance_delta:
        inc["balance"] = balance_delta

    if existing:
        upd: dict = {"last_visit_at": now_iso, "updated_at": now_iso}
        if name:
            upd["name"] = name
        if email:
            upd["email"] = email
        update_ops: dict = {"$set": upd, "$inc": inc}
        if visit_iso not in (existing.get("visit_dates") or []):
            update_ops["$push"] = {"visit_dates": visit_iso}
        await db.customers.update_one({"phone": phone}, update_ops)
    else:
        await db.customers.insert_one({
            "phone": phone,
            "name": name or "Customer",
            "email": email,
            "total_revenue": revenue,
            "loyalty_points": math.floor(revenue / 100),
            "time_by_activity": {k: v for k, v in activity_minutes.items() if v},
            "visit_dates": [visit_iso],
            "balance": balance_delta,
            "redemptions": [],
            "first_visit_at": now_iso,
            "last_visit_at": now_iso,
            "created_at": now_iso,
            "updated_at": now_iso,
        })


# ------- Auth Models -------
class LoginBody(BaseModel):
    email: EmailStr
    password: str


# ------- Auth Routes -------
@api.post("/auth/login")
async def login(body: LoginBody, response: Response):
    email = body.email.lower()
    user = await db.users.find_one({"email": email})
    if not user or not verify_password(body.password, user["password_hash"]):
        raise HTTPException(401, "Invalid email or password")
    token = create_access_token(str(user["_id"]), email)
    response.set_cookie("access_token", token, httponly=True, secure=False,
                        samesite="lax", max_age=7 * 24 * 3600, path="/")
    return {"token": token, "user": {"id": str(user["_id"]), "email": email, "name": user.get("name", "Owner")}}


@api.post("/auth/logout")
async def logout(response: Response):
    response.delete_cookie("access_token", path="/")
    return {"ok": True}


@api.get("/auth/me")
async def me(current=Depends(get_current_user)):
    return current


# ------- Config endpoint -------
@api.get("/config/activities")
async def get_activities():
    return [{"key": k, **v} for k, v in ACTIVITIES.items()]


# =====================================================
# PRICING (Team Sessions billing config)
# =====================================================
class PriceTier(BaseModel):
    min_qty: int
    max_qty: Optional[int] = None
    price: float


class PriceModel(BaseModel):
    key: str
    label: str
    price: float


class PricingRuleUpdate(BaseModel):
    flat_price: Optional[float] = None
    tiers: Optional[List[PriceTier]] = None
    models: Optional[List[PriceModel]] = None


@api.get("/pricing")
async def list_pricing(_=Depends(get_current_user)):
    docs = await db.pricing_rules.find({}).to_list(100)
    return [serialize(d) for d in docs]


@api.put("/pricing/{key}")
async def update_pricing(key: str, body: PricingRuleUpdate, _=Depends(get_current_user)):
    rule = await db.pricing_rules.find_one({"key": key})
    if not rule:
        raise HTTPException(404, "Unknown pricing key")
    upd = {}
    if body.flat_price is not None:
        upd["flat_price"] = body.flat_price
    if body.tiers is not None:
        upd["tiers"] = [t.model_dump() for t in body.tiers]
    if body.models is not None:
        upd["models"] = [m.model_dump() for m in body.models]
    if rule["rate_type"] == "flat" and "flat_price" not in upd: 
        raise HTTPException(400, "flat_price is required for this rule")
    if rule["rate_type"] == "tiered_qty" and "tiers" not in upd:
        raise HTTPException(400, "tiers is required for this rule")
    if rule["rate_type"] == "per_model" and "models" not in upd:
        raise HTTPException(400, "models is required for this rule")
    upd["updated_at"] = to_iso(datetime.now(timezone.utc))
    await db.pricing_rules.update_one({"key": key}, {"$set": upd})
    doc = await db.pricing_rules.find_one({"key": key})
    return serialize(doc)


def _tier_price_for_qty(tiers: list, qty: int) -> float:
    matches = [t for t in tiers if t["min_qty"] <= qty and (t.get("max_qty") is None or qty <= t["max_qty"])]
    if not matches:
        # fall back to the highest-bound tier for quantities above every defined range
        matches = [max(tiers, key=lambda t: t["min_qty"])]
    return matches[0]["price"]


def _is_happy_hour(as_of: Optional[datetime] = None) -> bool:
    dt = as_of or datetime.now(timezone.utc)
    ist_time = dt.astimezone(ZoneInfo("Asia/Kolkata"))
    return 11 <= ist_time.hour <= 14


def compute_session_amount(rule: dict, quantity: Optional[int], models_selected: Optional[list], minutes: float, as_of: Optional[datetime] = None):
    unit_minutes = rule["billing_unit_minutes"]
    if rule["rate_type"] == "flat":
        interval_price = rule["flat_price"]
    elif rule["rate_type"] == "tiered_qty":
        if not quantity or quantity < 1:
            raise HTTPException(400, "quantity is required for this activity")
        tier_price = _tier_price_for_qty(rule["tiers"], quantity)
        if rule.get("tier_pricing", "per_unit") == "exact":
            interval_price = tier_price
        else:
            interval_price = quantity * tier_price
    elif rule["rate_type"] == "per_model":
        if not models_selected:
            raise HTTPException(400, "at least one model selection is required for this activity")
        price_by_key = {m["key"]: m["price"] for m in rule["models"]}
        interval_price = 0.0
        for sel in models_selected:
            if sel["key"] not in price_by_key:
                raise HTTPException(400, f"Unknown model '{sel['key']}' for this activity")
            interval_price += sel["qty"] * price_by_key[sel["key"]]
    else:
        raise HTTPException(400, "Unsupported rate_type")

    per_minute_rate = interval_price / unit_minutes
    if _is_happy_hour(as_of):
        per_minute_rate *= 0.9
    amount = round(minutes * per_minute_rate, 2)
    return amount, per_minute_rate


# =====================================================
# BOOKINGS
# =====================================================
class BookingCreate(BaseModel):
    activities: List[str]
    customer_name: str
    customer_phone: str
    start_time: datetime
    duration_minutes: int
    advance: Optional[float] = None
    notes: Optional[str] = ""


class BookingUpdate(BaseModel):
    activities: Optional[List[str]] = None
    customer_name: Optional[str] = None
    customer_phone: Optional[str] = None
    start_time: Optional[datetime] = None
    duration_minutes: Optional[int] = None
    advance: Optional[float] = None
    notes: Optional[str] = None
    status: Optional[Literal["scheduled", "completed", "cancelled"]] = None


async def _check_conflict(activities: List[str], start: datetime, end: datetime, exclude_id: Optional[str] = None):
    s_iso, e_iso = to_iso(start), to_iso(end)
    for activity in activities:
        capacity = ACTIVITIES.get(activity, {}).get("count", 1)
        q: dict = {
            "$or": [{"activities": activity}, {"activity": activity}],
            "status": {"$ne": "cancelled"},
            "start_time": {"$lt": e_iso},
            "end_time": {"$gt": s_iso},
        }
        if exclude_id:
            q["_id"] = {"$ne": ObjectId(exclude_id)}
        overlapping = await db.bookings.count_documents(q)
        if overlapping >= capacity:
            raise HTTPException(
                409,
                f"No {ACTIVITIES.get(activity, {}).get('label', activity)} unit available at that time (all {capacity} booked)",
            )


def _booking_activities(doc: dict) -> List[str]:
    return doc.get("activities") or ([doc["activity"]] if "activity" in doc else [])


@api.post("/bookings")
async def create_booking(body: BookingCreate, _=Depends(get_current_user)):
    if not body.activities:
        raise HTTPException(400, "Select at least one activity")
    for a in body.activities:
        if a not in ACTIVITIES:
            raise HTTPException(400, f"Invalid activity '{a}'")
    end_dt = body.start_time + timedelta(minutes=body.duration_minutes)
    await _check_conflict(body.activities, body.start_time, end_dt)
    doc = body.model_dump()
    doc["customer_phone"] = normalize_phone(body.customer_phone)
    doc["start_time"] = to_iso(body.start_time)
    doc["end_time"] = to_iso(end_dt)
    doc["status"] = "scheduled"
    doc["linked_team_id"] = None
    doc["created_at"] = to_iso(datetime.now(timezone.utc))
    res = await db.bookings.insert_one(doc)
    doc["_id"] = res.inserted_id
    return serialize(doc)


@api.get("/bookings")
async def list_bookings(
    activity: Optional[str] = None,
    start: Optional[str] = None,
    end: Optional[str] = None,
    _=Depends(get_current_user),
):
    q: dict = {}
    if activity:
        q["$or"] = [{"activities": activity}, {"activity": activity}]
    if start and end:
        q["start_time"] = {"$gte": start, "$lte": end}
    docs = await db.bookings.find(q).sort("start_time", 1).to_list(2000)
    return [serialize(d) for d in docs]


@api.patch("/bookings/{booking_id}")
async def update_booking(booking_id: str, body: BookingUpdate, _=Depends(get_current_user)):
    current = await db.bookings.find_one({"_id": ObjectId(booking_id)})
    if not current:
        raise HTTPException(404, "Not found")
    upd = {k: v for k, v in body.model_dump(exclude_none=True).items()}
    if "customer_phone" in upd:
        upd["customer_phone"] = normalize_phone(upd["customer_phone"])
    if "start_time" in upd:
        upd["start_time"] = to_iso(upd["start_time"])
    if "start_time" in upd or "duration_minutes" in upd:
        st = datetime.fromisoformat(upd.get("start_time", current["start_time"]))
        dur = upd.get("duration_minutes", current["duration_minutes"])
        end_dt = st + timedelta(minutes=dur)
        upd["end_time"] = to_iso(end_dt)
    else:
        st = datetime.fromisoformat(current["start_time"])
        end_dt = datetime.fromisoformat(current["end_time"])

    if any(k in upd for k in ("start_time", "duration_minutes", "activities")):
        new_status = upd.get("status", current.get("status", "scheduled"))
        if new_status != "cancelled":
            await _check_conflict(
                upd.get("activities", _booking_activities(current)),
                st,
                end_dt,
                exclude_id=booking_id,
            )
    # Auto-generate income transaction when marked completed (legacy single-price bookings only)
    if upd.get("status") == "completed" and current.get("status") != "completed":
        merged = {**current, **upd}
        if merged.get("price"):
            await db.transactions.insert_one({
                "type": "income",
                "category": "Bookings",
                "activity": merged.get("activity", ""),
                "amount": merged.get("price", 0),
                "description": f"Booking · {merged.get('customer_name', '')}",
                "date": merged.get("end_time", merged["start_time"]),
                "booking_id": booking_id,
                "created_at": to_iso(datetime.now(timezone.utc)),
            })
    await db.bookings.update_one({"_id": ObjectId(booking_id)}, {"$set": upd})
    doc = await db.bookings.find_one({"_id": ObjectId(booking_id)})
    return serialize(doc)


@api.delete("/bookings/{booking_id}")
async def delete_booking(booking_id: str, _=Depends(get_current_user)):
    await db.bookings.delete_one({"_id": ObjectId(booking_id)})
    return {"ok": True}


# =====================================================
# TRANSACTIONS (Income & Expenses)
# =====================================================
class TxnCreate(BaseModel):
    type: Literal["income", "expense"]
    category: str
    amount: float
    description: Optional[str] = ""
    date: datetime
    activity: Optional[str] = None


class TxnUpdate(BaseModel):
    type: Optional[Literal["income", "expense"]] = None
    category: Optional[str] = None
    amount: Optional[float] = None
    description: Optional[str] = None
    date: Optional[datetime] = None
    activity: Optional[str] = None


@api.post("/transactions")
async def create_txn(body: TxnCreate, _=Depends(get_current_user)):
    doc = body.model_dump()
    doc["date"] = to_iso(body.date)
    doc["created_at"] = to_iso(datetime.now(timezone.utc))
    res = await db.transactions.insert_one(doc)
    doc["_id"] = res.inserted_id
    return serialize(doc)


@api.get("/transactions")
async def list_txn(
    type: Optional[str] = None,
    start: Optional[str] = None,
    end: Optional[str] = None,
    _=Depends(get_current_user),
):
    q: dict = {}
    if type:
        q["type"] = type
    if start and end:
        q["date"] = {"$gte": start, "$lte": end}
    docs = await db.transactions.find(q).sort("date", -1).to_list(5000)
    return [serialize(d) for d in docs]


@api.patch("/transactions/{txn_id}")
async def update_txn(txn_id: str, body: TxnUpdate, _=Depends(get_current_user)):
    upd = {k: v for k, v in body.model_dump(exclude_none=True).items()}
    if "date" in upd:
        upd["date"] = to_iso(upd["date"])
    await db.transactions.update_one({"_id": ObjectId(txn_id)}, {"$set": upd})
    doc = await db.transactions.find_one({"_id": ObjectId(txn_id)})
    return serialize(doc)


@api.delete("/transactions/{txn_id}")
async def delete_txn(txn_id: str, _=Depends(get_current_user)):
    await db.transactions.delete_one({"_id": ObjectId(txn_id)})
    return {"ok": True}


# =====================================================
# TEAMS (Team-based transaction & billing system)
# =====================================================
class TeamCreate(BaseModel):
    name: Optional[str] = ""
    num_players: Optional[int] = None
    booking_id: Optional[str] = None
    customer_phone: str
    customer_email: Optional[EmailStr] = None


class ModelSelection(BaseModel):
    key: str
    qty: int


class SessionCreate(BaseModel):
    activity: str
    quantity: Optional[int] = None
    models: Optional[List[ModelSelection]] = None


async def _get_team_or_404(team_id: str) -> dict:
    team = await db.teams.find_one({"_id": ObjectId(team_id)})
    if not team:
        raise HTTPException(404, "Team not found")
    return team


async def _get_session_or_404(team_id: str, session_id: str) -> dict:
    session = await db.team_sessions.find_one({"_id": ObjectId(session_id), "team_id": team_id})
    if not session:
        raise HTTPException(404, "Session not found")
    return session


@api.post("/teams")
async def create_team(body: TeamCreate, _=Depends(get_current_user)):
    booking = None
    if body.booking_id:
        booking = await db.bookings.find_one({"_id": ObjectId(body.booking_id)})
        if not booking:
            raise HTTPException(404, "Booking not found")
        if booking.get("linked_team_id"):
            raise HTTPException(400, "This booking's advance has already been applied to a team")
        if booking.get("status") == "cancelled":
            raise HTTPException(400, "Cannot link a cancelled booking")

    name = (body.name or "").strip()
    if not name and booking:
        name = booking.get("customer_name", "")
    if name:
        existing = await db.teams.find_one({
            "status": "active",
            "name": {"$regex": f"^{re.escape(name)}$", "$options": "i"},
        })
        if existing:
            raise HTTPException(409, f"An active team named '{name}' already exists")

    doc = {
        "name": name,
        "num_players": body.num_players,
        "status": "active",
        "linked_booking_id": body.booking_id,
        "customer_phone": normalize_phone(body.customer_phone),
        "customer_email": body.customer_email,
        "advance_amount": (booking.get("advance") or 0) if booking else 0,
        "created_at": to_iso(datetime.now(timezone.utc)),
    }
    res = await db.teams.insert_one(doc)
    doc["_id"] = res.inserted_id
    team_id = str(res.inserted_id)

    if booking:
        await db.bookings.update_one(
            {"_id": booking["_id"]},
            {"$set": {"linked_team_id": team_id, "status": "completed"}},
        )
        for activity in _booking_activities(booking):
            rule = await db.pricing_rules.find_one({"key": activity})
            if rule and rule["rate_type"] == "flat":
                await db.team_sessions.insert_one({
                    "team_id": team_id,
                    "activity": activity,
                    "quantity": None,
                    "models": None,
                    "status": "pending",
                    "start_time": None,
                    "stop_time": None,
                    "duration_minutes": None,
                    "amount": None,
                    "transaction_id": None,
                    "created_at": to_iso(datetime.now(timezone.utc)),
                })

    return serialize(doc)


@api.get("/teams")
async def list_teams(status: Optional[str] = None, _=Depends(get_current_user)):
    q: dict = {}
    if status:
        q["status"] = status
    teams = await db.teams.find(q).sort("created_at", -1).to_list(1000)
    if not teams:
        return []
    team_ids = [str(t["_id"]) for t in teams]
    sessions = await db.team_sessions.find({"team_id": {"$in": team_ids}}).sort("created_at", 1).to_list(5000)
    by_team: dict = {}
    for s in sessions:
        by_team.setdefault(s["team_id"], []).append(serialize(s))
    out = []
    for t in teams:
        d = serialize(t)
        d["sessions"] = by_team.get(d["id"], [])
        out.append(d)
    return out


@api.delete("/teams/{team_id}")
async def delete_team(team_id: str, _=Depends(get_current_user)):
    await _get_team_or_404(team_id)
    completed = await db.team_sessions.count_documents({"team_id": team_id, "status": "completed"})
    if completed:
        raise HTTPException(400, "Cannot delete a team with completed sessions")
    await db.team_sessions.delete_many({"team_id": team_id})
    await db.teams.delete_one({"_id": ObjectId(team_id)})
    return {"ok": True}


@api.post("/teams/{team_id}/sessions")
async def add_session(team_id: str, body: SessionCreate, _=Depends(get_current_user)):
    team = await _get_team_or_404(team_id)
    if team["status"] != "active":
        raise HTTPException(400, "Team is not active")
    rule = await db.pricing_rules.find_one({"key": body.activity})
    if not rule:
        raise HTTPException(400, "Invalid activity")
    if rule["rate_type"] == "tiered_qty" and (not body.quantity or body.quantity < 1):
        raise HTTPException(400, "quantity is required for this activity")
    if rule["rate_type"] == "per_model" and not body.models:
        raise HTTPException(400, "at least one model selection is required for this activity")

    doc = {
        "team_id": team_id,
        "activity": body.activity,
        "quantity": body.quantity,
        "models": [m.model_dump() for m in body.models] if body.models else None,
        "status": "pending",
        "start_time": None,
        "stop_time": None,
        "duration_minutes": None,
        "amount": None,
        "transaction_id": None,
        "created_at": to_iso(datetime.now(timezone.utc)),
    }
    res = await db.team_sessions.insert_one(doc)
    doc["_id"] = res.inserted_id
    return serialize(doc)


@api.delete("/teams/{team_id}/sessions/{session_id}")
async def delete_session(team_id: str, session_id: str, _=Depends(get_current_user)):
    session = await _get_session_or_404(team_id, session_id)
    if session["status"] != "pending":
        raise HTTPException(400, "Only a not-yet-started game can be removed")
    await db.team_sessions.delete_one({"_id": ObjectId(session_id)})
    return {"ok": True}


@api.patch("/teams/{team_id}/sessions/{session_id}/start")
async def start_session(team_id: str, session_id: str, _=Depends(get_current_user)):
    session = await _get_session_or_404(team_id, session_id)
    if session["status"] != "pending":
        raise HTTPException(400, "Session already started")
    now = to_iso(datetime.now(timezone.utc))
    await db.team_sessions.update_one(
        {"_id": ObjectId(session_id)},
        {"$set": {"status": "active", "start_time": now}},
    )
    doc = await db.team_sessions.find_one({"_id": ObjectId(session_id)})
    return serialize(doc)


@api.patch("/teams/{team_id}/sessions/{session_id}/stop")
async def stop_session(team_id: str, session_id: str, _=Depends(get_current_user)):
    session = await _get_session_or_404(team_id, session_id)
    if session["status"] != "active":
        raise HTTPException(400, "Session is not active")
    team = await _get_team_or_404(team_id)
    rule = await db.pricing_rules.find_one({"key": session["activity"]})
    if not rule:
        raise HTTPException(400, "Pricing rule missing for this activity")

    start_dt = datetime.fromisoformat(session["start_time"])
    stop_dt = datetime.now(timezone.utc)
    minutes = (stop_dt - start_dt).total_seconds() / 60
    amount, _rate = compute_session_amount(rule, session.get("quantity"), session.get("models"), minutes, as_of=stop_dt)
    stop_iso = to_iso(stop_dt)

    txn_doc = {
        "type": "income",
        "category": "Team Session",
        "activity": session["activity"],
        "amount": amount,
        "description": f"Team Session · {team.get('name') or 'Walk-in'} · {rule['label']}",
        "date": stop_iso,
        "team_id": team_id,
        "session_id": session_id,
        "created_at": stop_iso,
    }
    txn_res = await db.transactions.insert_one(txn_doc)

    await db.team_sessions.update_one(
        {"_id": ObjectId(session_id)},
        {"$set": {
            "status": "completed",
            "stop_time": stop_iso,
            "duration_minutes": round(minutes, 2),
            "amount": amount,
            "transaction_id": str(txn_res.inserted_id),
        }},
    )
    doc = await db.team_sessions.find_one({"_id": ObjectId(session_id)})
    return serialize(doc)


class TeamEndBody(BaseModel):
    payment_method: Literal["upi", "card", "cash"]
    amount_paid: float
    balance_settled: bool = True


@api.post("/teams/{team_id}/end")
async def end_team(team_id: str, body: TeamEndBody, _=Depends(get_current_user)):
    team = await _get_team_or_404(team_id)
    if team["status"] != "active":
        raise HTTPException(400, "Team is already ended")
    open_sessions = await db.team_sessions.count_documents(
        {"team_id": team_id, "status": {"$in": ["pending", "active"]}}
    )
    if open_sessions:
        raise HTTPException(400, "Stop all sessions before ending the team")

    completed = await db.team_sessions.find({"team_id": team_id, "status": "completed"}).to_list(1000)
    total = round(sum(s["amount"] for s in completed), 2)
    advance = team.get("advance_amount", 0) or 0
    amount_due = round(total - advance, 2)
    balance = round(amount_due - body.amount_paid, 2)
    ended_at = to_iso(datetime.now(timezone.utc))
    await db.teams.update_one(
        {"_id": ObjectId(team_id)},
        {"$set": {
            "status": "completed",
            "ended_at": ended_at,
            "total_amount": total,
            "amount_due": amount_due,
            "payment_method": body.payment_method,
            "amount_paid": body.amount_paid,
            "balance": balance,
            "balance_settled": body.balance_settled,
        }},
    )

    activity_minutes: dict = {}
    for s in completed:
        activity_minutes[s["activity"]] = activity_minutes.get(s["activity"], 0) + (s.get("duration_minutes") or 0)
    await _record_visit(
        phone=team["customer_phone"],
        name=team.get("name") or "Customer",
        email=team.get("customer_email"),
        revenue=total,
        activity_minutes=activity_minutes,
        visit_date=datetime.now(timezone.utc).date(),
        balance_delta=0.0 if body.balance_settled else balance,
    )

    doc = await db.teams.find_one({"_id": ObjectId(team_id)})
    out = serialize(doc)
    out["sessions"] = [serialize(s) for s in completed]
    return out


# =====================================================
# CUSTOMERS
# =====================================================
class CustomerUpdate(BaseModel):
    name: Optional[str] = None
    email: Optional[EmailStr] = None


class RedeemBody(BaseModel):
    points: int
    note: Optional[str] = ""


class SettleBalanceBody(BaseModel):
    amount: float
    note: Optional[str] = ""


def _customer_out(doc: dict) -> dict:
    d = dict(doc)
    d["id"] = str(d.pop("_id"))
    d["total_visits"] = len(d.get("visit_dates") or [])
    return d


async def _get_customer_or_404(phone: str) -> dict:
    customer = await db.customers.find_one({"phone": normalize_phone(phone)})
    if not customer:
        raise HTTPException(404, "Customer not found")
    return customer


@api.get("/customers")
async def list_customers(search: Optional[str] = None, _=Depends(get_current_user)):
    q: dict = {}
    if search:
        q["$or"] = [
            {"phone": {"$regex": re.escape(search), "$options": "i"}},
            {"name": {"$regex": re.escape(search), "$options": "i"}},
        ]
    docs = await db.customers.find(q).sort("last_visit_at", -1).to_list(5000)
    return [_customer_out(d) for d in docs]


@api.get("/customers/{phone}")
async def get_customer(phone: str, _=Depends(get_current_user)):
    return _customer_out(await _get_customer_or_404(phone))


@api.patch("/customers/{phone}")
async def update_customer(phone: str, body: CustomerUpdate, _=Depends(get_current_user)):
    customer = await _get_customer_or_404(phone)
    upd = {k: v for k, v in body.model_dump(exclude_none=True).items()}
    if upd:
        upd["updated_at"] = to_iso(datetime.now(timezone.utc))
        await db.customers.update_one({"_id": customer["_id"]}, {"$set": upd})
    return _customer_out(await db.customers.find_one({"_id": customer["_id"]}))


@api.post("/customers/{phone}/redeem")
async def redeem_points(phone: str, body: RedeemBody, _=Depends(get_current_user)):
    customer = await _get_customer_or_404(phone)
    if body.points <= 0:
        raise HTTPException(400, "points must be positive")
    if body.points > customer.get("loyalty_points", 0):
        raise HTTPException(400, "Not enough loyalty points")
    now_iso = to_iso(datetime.now(timezone.utc))
    await db.customers.update_one(
        {"_id": customer["_id"]},
        {
            "$inc": {"loyalty_points": -body.points},
            "$push": {"redemptions": {"points": body.points, "note": body.note or "", "redeemed_at": now_iso}},
            "$set": {"updated_at": now_iso},
        },
    )
    return _customer_out(await db.customers.find_one({"_id": customer["_id"]}))


@api.post("/customers/{phone}/settle-balance")
async def settle_balance(phone: str, body: SettleBalanceBody, _=Depends(get_current_user)):
    customer = await _get_customer_or_404(phone)
    current_balance = customer.get("balance", 0) or 0
    if current_balance > 0:
        delta = -min(body.amount, current_balance)
    elif current_balance < 0:
        delta = min(body.amount, -current_balance)
    else:
        raise HTTPException(400, "This customer has no outstanding balance")
    now_iso = to_iso(datetime.now(timezone.utc))
    await db.customers.update_one(
        {"_id": customer["_id"]},
        {
            "$inc": {"balance": delta},
            "$push": {"redemptions": {"points": 0, "note": f"Balance settled: {body.note or ''}".strip(), "redeemed_at": now_iso}},
            "$set": {"updated_at": now_iso},
        },
    )
    return _customer_out(await db.customers.find_one({"_id": customer["_id"]}))


# =====================================================
# COMMUNITY
# =====================================================
class CommunityMemberCreate(BaseModel):
    name: str
    phone: str
    email: EmailStr


class CommunityPostCreate(BaseModel):
    title: str
    body: str
    post_type: Literal["update", "tournament", "news", "game"]


@api.get("/community/members")
async def list_community_members(_=Depends(get_current_user)):
    docs = await db.community_members.find({}).sort("joined_at", -1).to_list(5000)
    return [serialize(d) for d in docs]


@api.post("/community/members")
async def add_community_member(body: CommunityMemberCreate, _=Depends(get_current_user)):
    phone = normalize_phone(body.phone)
    if await db.community_members.find_one({"phone": phone}):
        raise HTTPException(409, "This phone number is already in the community")
    source = "customer" if await db.customers.find_one({"phone": phone}) else "manual"
    doc = {
        "name": body.name,
        "phone": phone,
        "email": body.email,
        "source": source,
        "joined_at": to_iso(datetime.now(timezone.utc)),
    }
    res = await db.community_members.insert_one(doc)
    doc["_id"] = res.inserted_id
    return serialize(doc)


@api.delete("/community/members/{member_id}")
async def remove_community_member(member_id: str, _=Depends(get_current_user)):
    await db.community_members.delete_one({"_id": ObjectId(member_id)})
    return {"ok": True}


@api.get("/community/posts")
async def list_community_posts(_=Depends(get_current_user)):
    docs = await db.community_posts.find({}).sort("created_at", -1).to_list(2000)
    return [serialize(d) for d in docs]


@api.post("/community/posts")
async def create_community_post(body: CommunityPostCreate, _=Depends(get_current_user)):
    recipients_count = await db.community_members.count_documents({})
    doc = {
        "title": body.title,
        "body": body.body,
        "post_type": body.post_type,
        "recipients_count": recipients_count,
        "created_at": to_iso(datetime.now(timezone.utc)),
    }
    res = await db.community_posts.insert_one(doc)
    doc["_id"] = res.inserted_id
    return serialize(doc)


@api.delete("/community/posts/{post_id}")
async def delete_community_post(post_id: str, _=Depends(get_current_user)):
    await db.community_posts.delete_one({"_id": ObjectId(post_id)})
    return {"ok": True}


# =====================================================
# MAINTENANCE
# =====================================================
class MaintCreate(BaseModel):
    activity: str
    unit_index: int = 0
    title: str
    description: Optional[str] = ""
    scheduled_date: datetime
    cost: Optional[float] = 0
    status: Literal["pending", "in_progress", "completed"] = "pending"


class MaintUpdate(BaseModel):
    activity: Optional[str] = None
    unit_index: Optional[int] = None
    title: Optional[str] = None
    description: Optional[str] = None
    scheduled_date: Optional[datetime] = None
    cost: Optional[float] = None
    status: Optional[Literal["pending", "in_progress", "completed"]] = None


@api.post("/maintenance")
async def create_maint(body: MaintCreate, _=Depends(get_current_user)):
    doc = body.model_dump()
    doc["scheduled_date"] = to_iso(body.scheduled_date)
    doc["created_at"] = to_iso(datetime.now(timezone.utc))
    res = await db.maintenance.insert_one(doc)
    doc["_id"] = res.inserted_id
    return serialize(doc)


@api.get("/maintenance")
async def list_maint(_=Depends(get_current_user)):
    docs = await db.maintenance.find({}).sort("scheduled_date", -1).to_list(2000)
    return [serialize(d) for d in docs]


@api.patch("/maintenance/{mid}")
async def update_maint(mid: str, body: MaintUpdate, _=Depends(get_current_user)):
    upd = {k: v for k, v in body.model_dump(exclude_none=True).items()}
    if "scheduled_date" in upd:
        upd["scheduled_date"] = to_iso(upd["scheduled_date"])
    await db.maintenance.update_one({"_id": ObjectId(mid)}, {"$set": upd})
    doc = await db.maintenance.find_one({"_id": ObjectId(mid)})
    return serialize(doc)


@api.delete("/maintenance/{mid}")
async def delete_maint(mid: str, _=Depends(get_current_user)):
    await db.maintenance.delete_one({"_id": ObjectId(mid)})
    return {"ok": True}


# =====================================================
# REMINDERS
# =====================================================
class ReminderCreate(BaseModel):
    title: str
    description: Optional[str] = ""
    remind_at: datetime


class ReminderUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    remind_at: Optional[datetime] = None
    done: Optional[bool] = None


@api.post("/reminders")
async def create_reminder(body: ReminderCreate, _=Depends(get_current_user)):
    doc = body.model_dump()
    doc["remind_at"] = to_iso(body.remind_at)
    doc["done"] = False
    doc["created_at"] = to_iso(datetime.now(timezone.utc))
    res = await db.reminders.insert_one(doc)
    doc["_id"] = res.inserted_id
    return serialize(doc)


@api.get("/reminders")
async def list_reminders(_=Depends(get_current_user)):
    docs = await db.reminders.find({}).sort("remind_at", 1).to_list(1000)
    return [serialize(d) for d in docs]


@api.patch("/reminders/{rid}")
async def update_reminder(rid: str, body: ReminderUpdate, _=Depends(get_current_user)):
    upd = {k: v for k, v in body.model_dump(exclude_none=True).items()}
    if "remind_at" in upd:
        upd["remind_at"] = to_iso(upd["remind_at"])
    await db.reminders.update_one({"_id": ObjectId(rid)}, {"$set": upd})
    doc = await db.reminders.find_one({"_id": ObjectId(rid)})
    return serialize(doc)


@api.delete("/reminders/{rid}")
async def delete_reminder(rid: str, _=Depends(get_current_user)):
    await db.reminders.delete_one({"_id": ObjectId(rid)})
    return {"ok": True}


# =====================================================
# DASHBOARD ANALYTICS
# =====================================================
@api.get("/analytics/summary")
async def analytics_summary(_=Depends(get_current_user)):
    now = datetime.now(timezone.utc)
    month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    month_iso = to_iso(month_start)

    txns = await db.transactions.find({"date": {"$gte": month_iso}}).to_list(5000)
    income_m = sum(t["amount"] for t in txns if t["type"] == "income")
    expense_m = sum(t["amount"] for t in txns if t["type"] == "expense")

    all_txns = await db.transactions.find({}).to_list(10000)
    income_total = sum(t["amount"] for t in all_txns if t["type"] == "income")
    expense_total = sum(t["amount"] for t in all_txns if t["type"] == "expense")

    # Bookings this month
    bookings_m = await db.bookings.count_documents({"start_time": {"$gte": month_iso}})
    # Pending maintenance
    pending_maint = await db.maintenance.count_documents({"status": {"$ne": "completed"}})
    # Upcoming reminders (next 7 days)
    week_end = to_iso(now + timedelta(days=7))
    upcoming_rem = await db.reminders.count_documents({
        "done": False, "remind_at": {"$gte": to_iso(now), "$lte": week_end}
    })

    # Last 6 months chart
    monthly = []
    for i in range(5, -1, -1):
        # compute month
        y = now.year
        m = now.month - i
        while m <= 0:
            m += 12
            y -= 1
        start = datetime(y, m, 1, tzinfo=timezone.utc)
        if m == 12:
            end = datetime(y + 1, 1, 1, tzinfo=timezone.utc)
        else:
            end = datetime(y, m + 1, 1, tzinfo=timezone.utc)
        s_iso, e_iso = to_iso(start), to_iso(end)
        inc = sum(t["amount"] for t in all_txns if t["type"] == "income" and s_iso <= t["date"] < e_iso)
        exp = sum(t["amount"] for t in all_txns if t["type"] == "expense" and s_iso <= t["date"] < e_iso)
        monthly.append({"month": start.strftime("%b %Y"), "income": inc, "expense": exp})

    # Popular activities (bookings count)
    all_bookings = await db.bookings.find({}).to_list(10000)
    activity_counts = {}
    activity_revenue = {}
    for b in all_bookings:
        for a in _booking_activities(b):
            activity_counts[a] = activity_counts.get(a, 0) + 1
            activity_revenue[a] = activity_revenue.get(a, 0) + b.get("price", 0)

    popular = [
        {
            "activity": k,
            "label": ACTIVITIES.get(k, {}).get("label", k),
            "count": activity_counts.get(k, 0),
            "revenue": activity_revenue.get(k, 0),
        }
        for k in ACTIVITIES.keys()
    ]
    popular.sort(key=lambda x: x["count"], reverse=True)

    # Income by activity (all-time) - from transactions with activity field
    income_by_activity = {k: 0 for k in ACTIVITIES.keys()}
    for t in all_txns:
        if t.get("type") == "income" and t.get("activity") in income_by_activity:
            income_by_activity[t["activity"]] += t["amount"]
    income_activity = [
        {"activity": k, "label": ACTIVITIES[k]["label"], "income": v}
        for k, v in income_by_activity.items() if v > 0
    ]
    income_activity.sort(key=lambda x: x["income"], reverse=True)

    return {
        "kpis": {
            "income_month": income_m,
            "expense_month": expense_m,
            "profit_month": income_m - expense_m,
            "income_total": income_total,
            "expense_total": expense_total,
            "profit_total": income_total - expense_total,
            "bookings_month": bookings_m,
            "pending_maintenance": pending_maint,
            "upcoming_reminders": upcoming_rem,
        },
        "monthly": monthly,
        "popular": popular,
        "income_by_activity": income_activity,
    }


# =====================================================
# EXCEL EXPORT
# =====================================================
def _build_workbook(sheets: dict) -> io.BytesIO:
    wb = Workbook()
    wb.remove(wb.active)
    for name, (headers, rows) in sheets.items():
        ws = wb.create_sheet(name)
        ws.append(headers)
        for r in rows:
            ws.append(r)
    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    return buf


@api.get("/reports/export")
async def export_report(
    kind: str = Query("all"),
    start: Optional[str] = None,
    end: Optional[str] = None,
    _=Depends(get_current_user),
):
    tq: dict = {}
    bq: dict = {}
    if start and end:
        tq["date"] = {"$gte": start, "$lte": end}
        bq["start_time"] = {"$gte": start, "$lte": end}

    sheets = {}

    if kind in ("all", "transactions"):
        txns = await db.transactions.find(tq).sort("date", -1).to_list(10000)
        sheets["Transactions"] = (
            ["Date", "Type", "Category", "Activity", "Amount (INR)", "Description"],
            [[t["date"], t["type"], t.get("category", ""),
              ACTIVITIES.get(t.get("activity", ""), {}).get("label", "") if t.get("activity") else "",
              t["amount"], t.get("description", "")] for t in txns],
        )

    if kind in ("all", "bookings"):
        bookings = await db.bookings.find(bq).sort("start_time", -1).to_list(10000)
        sheets["Bookings"] = (
            ["Start", "Activity", "Unit", "Customer", "Phone", "Duration (min)", "Price (INR)", "Advance (INR)", "Status", "Notes"],
            [
                [
                    b["start_time"],
                    ", ".join(ACTIVITIES.get(a, {}).get("label", a) for a in _booking_activities(b)),
                    (b["unit_index"] + 1) if "unit_index" in b else "",
                    b["customer_name"],
                    b["customer_phone"],
                    b["duration_minutes"],
                    b.get("price", 0),
                    b.get("advance", 0),
                    b.get("status", "scheduled"),
                    b.get("notes", ""),
                ]
                for b in bookings
            ],
        )

    if kind in ("all", "maintenance"):
        maint = await db.maintenance.find({}).sort("scheduled_date", -1).to_list(5000)
        sheets["Maintenance"] = (
            ["Date", "Activity", "Unit", "Title", "Description", "Cost (INR)", "Status"],
            [
                [
                    m["scheduled_date"],
                    ACTIVITIES.get(m["activity"], {}).get("label", m["activity"]),
                    m.get("unit_index", 0) + 1,
                    m["title"],
                    m.get("description", ""),
                    m.get("cost", 0),
                    m["status"],
                ]
                for m in maint
            ],
        )

    if not sheets:
        raise HTTPException(400, "No data to export")

    buf = _build_workbook(sheets)
    filename = f"breakpoint_report_{datetime.now().strftime('%Y%m%d_%H%M%S')}.xlsx"
    return StreamingResponse(
        buf,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


# ------- Mount + CORS + startup -------
app.include_router(api)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
async def startup():
    await db.users.create_index("email", unique=True)
    await db.bookings.create_index([("activity", 1), ("start_time", 1)])
    await db.transactions.create_index("date")
    await db.team_sessions.create_index("team_id")
    await db.teams.create_index("status")
    await db.customers.create_index("phone", unique=True)
    await db.community_members.create_index("phone", unique=True)

    seeded_at = to_iso(datetime.now(timezone.utc))
    if await db.pricing_rules.count_documents({}) == 0:
        await db.pricing_rules.insert_many([{**p, "updated_at": seeded_at} for p in DEFAULT_PRICING])
        logger.info("Pricing rules seeded")
    else:
        # Fix existing saved RC pricing if an older combined-tier format still exists.
        for key in ("rc_drift", "rc_construction"):
            default_rule = next((p for p in DEFAULT_PRICING if p["key"] == key), None)
            if not default_rule:
                continue
            existing = await db.pricing_rules.find_one({"key": key})
            if not existing:
                await db.pricing_rules.insert_one({**default_rule, "updated_at": seeded_at})
                continue
            if existing.get("tier_pricing") != default_rule["tier_pricing"] or existing.get("tiers") != default_rule["tiers"]:
                await db.pricing_rules.update_one(
                    {"key": key},
                    {"$set": {"tier_pricing": default_rule["tier_pricing"], "tiers": default_rule["tiers"], "updated_at": seeded_at}},
                )
                logger.info(f"Pricing rule '{key}' synced to exact per-car tiers")

    admin_email = os.environ["ADMIN_EMAIL"].lower()
    admin_password = os.environ["ADMIN_PASSWORD"]
    existing = await db.users.find_one({"email": admin_email})
    if not existing:
        await db.users.insert_one({
            "email": admin_email,
            "password_hash": hash_password(admin_password),
            "name": "Owner",
            "role": "owner",
            "created_at": datetime.now(timezone.utc),
        })
        logger.info(f"Admin seeded: {admin_email}")
    elif not verify_password(admin_password, existing["password_hash"]):
        await db.users.update_one(
            {"email": admin_email},
            {"$set": {"password_hash": hash_password(admin_password)}},
        )


@app.on_event("shutdown")
async def shutdown():
    client.close()

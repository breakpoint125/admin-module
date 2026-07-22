from dotenv import load_dotenv
from pathlib import Path
ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

import os
import io
import logging
import bcrypt
import jwt
from datetime import datetime, timezone, timedelta
from typing import List, Optional, Literal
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
# BOOKINGS
# =====================================================
class BookingCreate(BaseModel):
    activity: str
    unit_index: int = 0  # for PS5#1/#2 etc.
    customer_name: str
    customer_phone: str
    start_time: datetime
    duration_minutes: int
    price: float
    notes: Optional[str] = ""


class BookingUpdate(BaseModel):
    activity: Optional[str] = None
    unit_index: Optional[int] = None
    customer_name: Optional[str] = None
    customer_phone: Optional[str] = None
    start_time: Optional[datetime] = None
    duration_minutes: Optional[int] = None
    price: Optional[float] = None
    notes: Optional[str] = None
    status: Optional[Literal["scheduled", "completed", "cancelled"]] = None


async def _check_conflict(activity: str, unit_index: int, start: datetime, end: datetime, exclude_id: Optional[str] = None):
    s_iso, e_iso = to_iso(start), to_iso(end)
    q: dict = {
        "activity": activity,
        "unit_index": unit_index,
        "status": {"$ne": "cancelled"},
        "start_time": {"$lt": e_iso},
        "end_time": {"$gt": s_iso},
    }
    if exclude_id:
        q["_id"] = {"$ne": ObjectId(exclude_id)}
    clash = await db.bookings.find_one(q)
    if clash:
        raise HTTPException(
            409,
            f"Conflicts with booking for {clash.get('customer_name')} at {clash['start_time'][11:16]}",
        )


@api.post("/bookings")
async def create_booking(body: BookingCreate, _=Depends(get_current_user)):
    if body.activity not in ACTIVITIES:
        raise HTTPException(400, "Invalid activity")
    end_dt = body.start_time + timedelta(minutes=body.duration_minutes)
    await _check_conflict(body.activity, body.unit_index, body.start_time, end_dt)
    doc = body.model_dump()
    doc["start_time"] = to_iso(body.start_time)
    doc["end_time"] = to_iso(end_dt)
    doc["status"] = "scheduled"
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
        q["activity"] = activity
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

    if any(k in upd for k in ("start_time", "duration_minutes", "unit_index", "activity")):
        new_status = upd.get("status", current.get("status", "scheduled"))
        if new_status != "cancelled":
            await _check_conflict(
                upd.get("activity", current["activity"]),
                upd.get("unit_index", current.get("unit_index", 0)),
                st,
                end_dt,
                exclude_id=booking_id,
            )
    # Auto-generate income transaction when marked completed
    if upd.get("status") == "completed" and current.get("status") != "completed":
        merged = {**current, **upd}
        await db.transactions.insert_one({
            "type": "income",
            "category": "Bookings",
            "activity": merged["activity"],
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
        activity_counts[b["activity"]] = activity_counts.get(b["activity"], 0) + 1
        activity_revenue[b["activity"]] = activity_revenue.get(b["activity"], 0) + b.get("price", 0)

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
            ["Start", "Activity", "Unit", "Customer", "Phone", "Duration (min)", "Price (INR)", "Status", "Notes"],
            [
                [
                    b["start_time"],
                    ACTIVITIES.get(b["activity"], {}).get("label", b["activity"]),
                    b.get("unit_index", 0) + 1,
                    b["customer_name"],
                    b["customer_phone"],
                    b["duration_minutes"],
                    b["price"],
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

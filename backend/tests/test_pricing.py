import importlib
import os
import sys
from datetime import datetime, timezone

ROOT_DIR = os.path.dirname(os.path.dirname(__file__))
if ROOT_DIR not in sys.path:
    sys.path.insert(0, ROOT_DIR)

os.environ.setdefault("MONGO_URL", "mongodb://localhost:27017")
os.environ.setdefault("DB_NAME", "testdb")
os.environ.setdefault("JWT_SECRET", "test-secret")
os.environ.setdefault("ADMIN_EMAIL", "admin@example.com")
os.environ.setdefault("ADMIN_PASSWORD", "password")

sys.modules.pop("server", None)
server = importlib.import_module("server")


def test_rc_rules_use_per_unit_pricing():
    pricing_by_key = {rule["key"]: rule for rule in server.DEFAULT_PRICING}

    assert pricing_by_key["ps5"]["tier_pricing"] == "exact"
    assert pricing_by_key["rc_drift"]["tier_pricing"] == "per_unit"
    assert pricing_by_key["rc_construction"]["tier_pricing"] == "per_unit"
    assert pricing_by_key["rc_drift"]["tiers"][2]["price"] == 133.33
    assert pricing_by_key["rc_construction"]["tiers"][2]["price"] == 133.33


def test_happy_hour_discount_applies():
    rule = {"billing_unit_minutes": 15, "rate_type": "flat", "flat_price": 100.0}

    normal_amount, _ = server.compute_session_amount(rule, None, None, 15, as_of=datetime(2026, 7, 30, 4, 30, tzinfo=timezone.utc))
    happy_hour_amount, _ = server.compute_session_amount(rule, None, None, 15, as_of=datetime(2026, 7, 30, 5, 30, tzinfo=timezone.utc))

    assert normal_amount == 100.0
    assert happy_hour_amount == 90.0

export const ACTIVITIES = [
  { key: "pool", label: "Pool Table", count: 1, icon: "target" },
  { key: "snooker", label: "Snooker Table", count: 1, icon: "circle-dot" },
  { key: "foosball", label: "Foosball Table", count: 1, icon: "gamepad-2" },
  { key: "ps5", label: "PS5", count: 2, icon: "gamepad" },
  { key: "rc_crawler", label: "RC Crawler", count: 5, icon: "car" },
  { key: "rc_drift", label: "RC Drift Car", count: 6, icon: "car-front" },
  { key: "rc_construction", label: "RC Construction", count: 4, icon: "truck" },
];

export const activityLabel = (key) =>
  ACTIVITIES.find((a) => a.key === key)?.label || key;

export const activityCount = (key) =>
  ACTIVITIES.find((a) => a.key === key)?.count || 1;

// Bookings may carry the new `activities` array or the legacy singular `activity` string.
export const bookingActivities = (b) =>
  b.activities || (b.activity ? [b.activity] : []);

export const CATEGORIES = {
  income: ["Bookings", "Walk-ins", "Membership", "Cafe", "Merchandise", "Other"],
  expense: ["Rent", "Utilities", "Salaries", "Maintenance", "Purchase", "Marketing", "Other"],
};

export const fmtINR = (n) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(n || 0);

export const INDIAN_PHONE_REGEX = /^[6-9]\d{9}$/;

export const isValidIndianPhone = (raw) => {
  const digits = (raw || "").replace(/[^0-9]/g, "").replace(/^(91)(\d{10})$/, "$2").replace(/^0(\d{10})$/, "$1");
  return INDIAN_PHONE_REGEX.test(digits);
};

import React, { useEffect, useState } from "react";
import api from "@/lib/api";
import { ACTIVITIES, activityLabel, activityCount, fmtINR, bookingActivities, isValidIndianPhone } from "@/lib/constants";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Plus, Trash2, ChevronLeft, ChevronRight, Clock, Pencil, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { format, addDays, startOfWeek, isSameDay } from "date-fns";

function toLocalISO(d) {
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60000).toISOString().slice(0, 16);
}

function BookingDialog({ open, onOpenChange, defaultActivity, editing, onSaved }) {
  const [form, setForm] = useState({
    activities: ["pool"],
    customer_name: "",
    customer_phone: "",
    start_time: toLocalISO(new Date()),
    duration_minutes: 60,
    advance: "",
    notes: "",
  });

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setForm({
        activities: bookingActivities(editing),
        customer_name: editing.customer_name,
        customer_phone: editing.customer_phone,
        start_time: toLocalISO(new Date(editing.start_time)),
        duration_minutes: editing.duration_minutes,
        advance: editing.advance ?? "",
        notes: editing.notes || "",
      });
    } else {
      const d = new Date();
      d.setSeconds(0, 0);
      setForm({
        activities: [defaultActivity || "pool"],
        customer_name: "",
        customer_phone: "",
        start_time: toLocalISO(d),
        duration_minutes: 60,
        advance: "",
        notes: "",
      });
    }
  }, [open, defaultActivity, editing]);

  const toggleActivity = (key) => {
    setForm((f) => ({
      ...f,
      activities: f.activities.includes(key)
        ? f.activities.filter((k) => k !== key)
        : [...f.activities, key],
    }));
  };

  const submit = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        activities: form.activities,
        customer_name: form.customer_name,
        customer_phone: form.customer_phone,
        start_time: new Date(form.start_time).toISOString(),
        duration_minutes: Number(form.duration_minutes),
        advance: form.advance === "" ? null : Number(form.advance),
        notes: form.notes,
      };
      if (editing) {
        await api.patch(`/bookings/${editing.id}`, payload);
        toast.success("Booking updated");
      } else {
        await api.post("/bookings", payload);
        toast.success("Booking created");
      }
      onSaved();
      onOpenChange(false);
    } catch (err) {
      const msg = err?.response?.data?.detail || "Failed to save booking";
      toast.error(typeof msg === "string" ? msg : "Failed to save booking");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-[#14141A] border-[#1F1F2E] text-white max-w-lg" data-testid="booking-dialog">
        <DialogHeader>
          <DialogTitle className="font-heading tracking-tight">
            {editing ? "Edit Booking" : "New Booking"}
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="grid grid-cols-2 gap-4">
          <div className="col-span-2">
            <Label className="text-[#94A3B8]">Activities (select one or more)</Label>
            <div className="flex flex-wrap gap-2 mt-1.5">
              {ACTIVITIES.map((a) => {
                const selected = form.activities.includes(a.key);
                return (
                  <button
                    key={a.key}
                    type="button"
                    onClick={() => toggleActivity(a.key)}
                    data-testid={`booking-activity-chip-${a.key}`}
                    className={`text-xs px-3 py-1.5 rounded-full border transition-colors ${
                      selected
                        ? "bg-[#EAB308] text-[#0A0A0E] border-[#EAB308]"
                        : "border-[#1F1F2E] text-[#94A3B8] hover:text-white hover:border-[#94A3B8]"
                    }`}
                  >
                    {a.label}
                  </button>
                );
              })}
            </div>
          </div>
          <div>
            <Label className="text-[#94A3B8]">Customer Name</Label>
            <Input required value={form.customer_name} onChange={(e) => setForm({ ...form, customer_name: e.target.value })}
              data-testid="booking-customer-name" className="bg-[#0A0A0E] border-[#1F1F2E]" />
          </div>
          <div>
            <Label className="text-[#94A3B8]">Phone</Label>
            <Input required type="tel" value={form.customer_phone} onChange={(e) => setForm({ ...form, customer_phone: e.target.value })}
              data-testid="booking-customer-phone" className="bg-[#0A0A0E] border-[#1F1F2E]" />
            {form.customer_phone.length > 0 && !isValidIndianPhone(form.customer_phone) && (
              <p className="text-xs text-[#EF4444] mt-1">Enter a valid 10-digit Indian mobile number</p>
            )}
          </div>
          <div>
            <Label className="text-[#94A3B8]">Start Time</Label>
            <Input type="datetime-local" required value={form.start_time}
              onChange={(e) => setForm({ ...form, start_time: e.target.value })}
              data-testid="booking-start-time" className="bg-[#0A0A0E] border-[#1F1F2E]" />
          </div>
          <div>
            <Label className="text-[#94A3B8]">Duration (min)</Label>
            <Input type="number" min="15" step="15" required value={form.duration_minutes}
              onChange={(e) => setForm({ ...form, duration_minutes: e.target.value })}
              data-testid="booking-duration" className="bg-[#0A0A0E] border-[#1F1F2E]" />
          </div>
          <div>
            <Label className="text-[#94A3B8]">Advance (₹, optional)</Label>
            <Input type="number" min="0" value={form.advance}
              onChange={(e) => setForm({ ...form, advance: e.target.value })}
              data-testid="booking-advance" className="bg-[#0A0A0E] border-[#1F1F2E]" />
          </div>
          <div className="col-span-2">
            <Label className="text-[#94A3B8]">Notes</Label>
            <Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="bg-[#0A0A0E] border-[#1F1F2E]" />
          </div>
          <DialogFooter className="col-span-2">
            <Button type="submit" disabled={form.activities.length === 0 || !isValidIndianPhone(form.customer_phone)} data-testid="booking-submit-btn"
              className="bg-[#EAB308] hover:bg-[#FDE047] text-[#0A0A0E] disabled:opacity-30">
              {editing ? "Update Booking" : "Create Booking"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const statusBadge = {
  scheduled: "bg-[#3B82F6]/15 text-[#3B82F6]",
  completed: "bg-[#10B981]/15 text-[#10B981]",
  cancelled: "bg-[#EF4444]/15 text-[#EF4444]",
};

function WeekCalendar({ bookings, activity, onDelete, onEdit, onComplete }) {
  const [anchor, setAnchor] = useState(() => startOfWeek(new Date(), { weekStartsOn: 1 }));
  const days = Array.from({ length: 7 }).map((_, i) => addDays(anchor, i));
  const filtered = bookings.filter((b) => bookingActivities(b).includes(activity));

  return (
    <div className="bg-[#14141A] border border-[#1F1F2E] rounded-lg p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-heading text-xl font-semibold tracking-tight">{activityLabel(activity)}</h3>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setAnchor(addDays(anchor, -7))}
            data-testid="calendar-prev-week" className="border-[#1F1F2E] bg-transparent hover:bg-[#0A0A0E]">
            <ChevronLeft className="w-4 h-4" />
          </Button>
          <span className="text-sm text-[#94A3B8] min-w-[180px] text-center">
            {format(anchor, "MMM d")} — {format(addDays(anchor, 6), "MMM d, yyyy")}
          </span>
          <Button variant="outline" size="sm" onClick={() => setAnchor(addDays(anchor, 7))}
            data-testid="calendar-next-week" className="border-[#1F1F2E] bg-transparent hover:bg-[#0A0A0E]">
            <ChevronRight className="w-4 h-4" />
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        {days.map((day) => {
          const dayBookings = filtered.filter((b) => isSameDay(new Date(b.start_time), day))
            .sort((a, b) => new Date(a.start_time) - new Date(b.start_time));
          const isToday = isSameDay(day, new Date());
          return (
            <div key={day.toISOString()} className={`border rounded-md p-2 min-h-[220px] ${isToday ? "border-[#EAB308]/60 bg-[#EAB308]/5" : "border-[#1F1F2E] bg-[#0A0A0E]"}`}>
              <div className="text-[10px] uppercase tracking-widest text-[#94A3B8]">{format(day, "EEE")}</div>
              <div className={`font-heading text-lg font-bold ${isToday ? "text-[#EAB308]" : ""}`}>{format(day, "d")}</div>
              <div className="mt-2 space-y-1.5">
                {dayBookings.map((b) => {
                  const otherActivities = bookingActivities(b).filter((a) => a !== activity);
                  return (
                  <div key={b.id} className={`group text-xs bg-[#14141A] border border-[#1F1F2E] rounded p-1.5 hover:border-[#EAB308]/50 transition-colors ${b.status === "cancelled" ? "opacity-50" : ""}`}
                    data-testid={`booking-card-${b.id}`}>
                    <div className="flex items-center justify-between gap-1">
                      <div className="font-medium truncate">{b.customer_name}</div>
                      <div className="opacity-0 group-hover:opacity-100 flex items-center gap-1">
                        {b.status !== "completed" && b.status !== "cancelled" && (
                          <button onClick={() => onComplete(b)} className="text-[#10B981]"
                            data-testid={`complete-booking-${b.id}`} title="Mark completed">
                            <CheckCircle2 className="w-3 h-3" />
                          </button>
                        )}
                        <button onClick={() => onEdit(b)} className="text-[#94A3B8] hover:text-white"
                          data-testid={`edit-booking-${b.id}`} title="Edit">
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button onClick={() => onDelete(b.id)} className="text-[#EF4444]"
                          data-testid={`delete-booking-${b.id}`} title="Delete">
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                    <div className="text-[10px] text-[#94A3B8] flex items-center gap-1">
                      <Clock className="w-2.5 h-2.5" />
                      {format(new Date(b.start_time), "HH:mm")} · {b.duration_minutes}m
                    </div>
                    <div className="flex items-center gap-1 mt-1 flex-wrap">
                      {b.unit_index != null && (
                        <Badge variant="outline" className="text-[9px] py-0 px-1 border-[#1F1F2E] text-[#94A3B8]">
                          #{b.unit_index + 1}
                        </Badge>
                      )}
                      <Badge className={`text-[9px] py-0 px-1 border-0 ${statusBadge[b.status] || ""}`}>
                        {b.status}
                      </Badge>
                      {otherActivities.length > 0 && (
                        <Badge variant="outline" className="text-[9px] py-0 px-1 border-[#1F1F2E] text-[#EAB308]">
                          + {otherActivities.map((a) => activityLabel(a)).join(", ")}
                        </Badge>
                      )}
                    </div>
                    {b.advance ? (
                      <div className="text-[10px] text-[#EAB308] mt-0.5">Advance: {fmtINR(b.advance)}</div>
                    ) : b.price ? (
                      <div className="text-[10px] text-[#EAB308] mt-0.5">{fmtINR(b.price)}</div>
                    ) : null}
                  </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function Bookings() {
  const [bookings, setBookings] = useState([]);
  const [tab, setTab] = useState("pool");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState(null);

  const load = () => api.get("/bookings").then((r) => setBookings(r.data));
  useEffect(() => { load(); }, []);

  const del = async (id) => {
    if (!confirm("Delete this booking?")) return;
    await api.delete(`/bookings/${id}`);
    toast.success("Booking deleted");
    load();
  };

  const openEdit = (b) => { setEditing(b); setDialogOpen(true); };
  const openNew = () => { setEditing(null); setDialogOpen(true); };

  const markComplete = async (b) => {
    if (!confirm(`Mark this booking as completed? A ₹${b.price} income transaction will be auto-created.`)) return;
    try {
      await api.patch(`/bookings/${b.id}`, { status: "completed" });
      toast.success("Booking completed. Income logged.");
      load();
    } catch (err) {
      toast.error("Failed to complete booking");
    }
  };

  return (
    <div className="space-y-6" data-testid="bookings-page">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-xs uppercase tracking-widest text-[#EAB308] mb-2">Schedule</div>
          <h1 className="font-heading text-4xl font-bold tracking-tight">Bookings</h1>
          <p className="text-sm text-[#94A3B8] mt-1">Manage your weekly booking calendar per activity.</p>
        </div>
        <Button onClick={openNew} data-testid="new-booking-btn"
          className="bg-[#EAB308] hover:bg-[#FDE047] text-[#0A0A0E]">
          <Plus className="w-4 h-4 mr-2" /> New Booking
        </Button>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="bg-[#14141A] border border-[#1F1F2E] h-auto flex-wrap p-1">
          {ACTIVITIES.map((a) => (
            <TabsTrigger key={a.key} value={a.key} data-testid={`booking-tab-${a.key}`}
              className="data-[state=active]:bg-[#EAB308] data-[state=active]:text-[#0A0A0E] text-[#94A3B8]">
              {a.label}
            </TabsTrigger>
          ))}
        </TabsList>
        {ACTIVITIES.map((a) => (
          <TabsContent key={a.key} value={a.key} className="mt-6">
            <WeekCalendar bookings={bookings} activity={a.key} onDelete={del} onEdit={openEdit} onComplete={markComplete} />
          </TabsContent>
        ))}
      </Tabs>

      <BookingDialog open={dialogOpen} onOpenChange={setDialogOpen} defaultActivity={tab} editing={editing} onSaved={load} />
    </div>
  );
}

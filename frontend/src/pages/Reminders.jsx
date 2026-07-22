import React, { useEffect, useMemo, useState } from "react";
import api from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Calendar } from "@/components/ui/calendar";
import { Plus, Trash2, Bell } from "lucide-react";
import { toast } from "sonner";
import { format, isSameDay, isPast } from "date-fns";

function RemDialog({ open, onOpenChange, onCreated, defaultDate }) {
  const [form, setForm] = useState({ title: "", description: "", remind_at: "" });

  useEffect(() => {
    if (open) {
      const d = defaultDate || new Date();
      d.setHours(9, 0, 0, 0);
      const off = d.getTimezoneOffset();
      setForm({ title: "", description: "", remind_at: new Date(d.getTime() - off * 60000).toISOString().slice(0, 16) });
    }
  }, [open, defaultDate]);

  const submit = async (e) => {
    e.preventDefault();
    try {
      await api.post("/reminders", {
        ...form,
        remind_at: new Date(form.remind_at).toISOString(),
      });
      toast.success("Reminder set");
      onCreated();
      onOpenChange(false);
    } catch (err) {
      toast.error("Failed");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-[#14141A] border-[#1F1F2E] text-white">
        <DialogHeader><DialogTitle className="font-heading tracking-tight">New Reminder</DialogTitle></DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div>
            <Label className="text-[#94A3B8]">Title</Label>
            <Input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })}
              data-testid="rem-title" className="bg-[#0A0A0E] border-[#1F1F2E]" />
          </div>
          <div>
            <Label className="text-[#94A3B8]">Date & Time</Label>
            <Input type="datetime-local" required value={form.remind_at}
              onChange={(e) => setForm({ ...form, remind_at: e.target.value })}
              data-testid="rem-datetime" className="bg-[#0A0A0E] border-[#1F1F2E]" />
          </div>
          <div>
            <Label className="text-[#94A3B8]">Details</Label>
            <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="bg-[#0A0A0E] border-[#1F1F2E]" />
          </div>
          <DialogFooter>
            <Button type="submit" data-testid="rem-submit-btn" className="bg-[#EAB308] hover:bg-[#FDE047] text-[#0A0A0E]">Save</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function Reminders() {
  const [items, setItems] = useState([]);
  const [selected, setSelected] = useState(new Date());
  const [dialogOpen, setDialogOpen] = useState(false);

  const load = () => api.get("/reminders").then((r) => setItems(r.data));
  useEffect(() => { load(); }, []);

  const del = async (id) => {
    if (!confirm("Delete reminder?")) return;
    await api.delete(`/reminders/${id}`);
    load();
  };

  const toggleDone = async (r) => {
    await api.patch(`/reminders/${r.id}`, { done: !r.done });
    load();
  };

  const daysWithReminders = useMemo(
    () => items.map((r) => new Date(r.remind_at)),
    [items]
  );

  const forDay = items.filter((r) => isSameDay(new Date(r.remind_at), selected))
    .sort((a, b) => new Date(a.remind_at) - new Date(b.remind_at));

  const upcoming = items.filter((r) => !r.done)
    .sort((a, b) => new Date(a.remind_at) - new Date(b.remind_at))
    .slice(0, 8);

  return (
    <div className="space-y-6" data-testid="reminders-page">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-xs uppercase tracking-widest text-[#EAB308] mb-2">Reminders</div>
          <h1 className="font-heading text-4xl font-bold tracking-tight">Calendar</h1>
          <p className="text-sm text-[#94A3B8] mt-1">Never miss a bill, restock or maintenance check.</p>
        </div>
        <Button onClick={() => setDialogOpen(true)} data-testid="new-rem-btn"
          className="bg-[#EAB308] hover:bg-[#FDE047] text-[#0A0A0E]">
          <Plus className="w-4 h-4 mr-2" /> New Reminder
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-[#14141A] border border-[#1F1F2E] rounded-lg p-4">
          <Calendar
            mode="single"
            selected={selected}
            onSelect={(d) => d && setSelected(d)}
            modifiers={{ hasEvent: daysWithReminders }}
            modifiersClassNames={{ hasEvent: "font-bold text-[#EAB308]" }}
            className="bg-transparent"
            data-testid="reminders-calendar"
          />
          <div className="mt-4 text-xs text-[#94A3B8] flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#EAB308]"></span>
            Day has reminder
          </div>
        </div>

        <div className="lg:col-span-2 space-y-6">
          <div className="bg-[#14141A] border border-[#1F1F2E] rounded-lg p-6">
            <h3 className="font-heading text-xl font-semibold tracking-tight mb-4">
              {format(selected, "EEEE, dd MMM yyyy")}
            </h3>
            {forDay.length === 0 ? (
              <div className="text-sm text-[#94A3B8] py-6 text-center">No reminders on this day.</div>
            ) : (
              <div className="space-y-2">
                {forDay.map((r) => (
                  <div key={r.id} data-testid={`rem-day-${r.id}`}
                    className="flex items-center gap-3 p-3 border border-[#1F1F2E] rounded-md hover:bg-[#0A0A0E]/50">
                    <Checkbox checked={r.done} onCheckedChange={() => toggleDone(r)}
                      data-testid={`rem-check-${r.id}`}
                      className="border-[#EAB308] data-[state=checked]:bg-[#EAB308] data-[state=checked]:text-[#0A0A0E]" />
                    <div className="flex-1">
                      <div className={`font-medium ${r.done ? "line-through text-[#94A3B8]" : ""}`}>{r.title}</div>
                      <div className="text-xs text-[#94A3B8]">{format(new Date(r.remind_at), "HH:mm")} {r.description && ` · ${r.description}`}</div>
                    </div>
                    <button onClick={() => del(r.id)} data-testid={`delete-rem-${r.id}`} className="text-[#94A3B8] hover:text-[#EF4444]">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-[#14141A] border border-[#1F1F2E] rounded-lg p-6">
            <h3 className="font-heading text-xl font-semibold tracking-tight mb-4 flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#EAB308]" /> Upcoming
            </h3>
            {upcoming.length === 0 ? (
              <div className="text-sm text-[#94A3B8] py-6 text-center">All clear. No pending reminders.</div>
            ) : (
              <div className="space-y-2">
                {upcoming.map((r) => {
                  const overdue = isPast(new Date(r.remind_at));
                  return (
                    <div key={r.id} className="flex items-center gap-3 p-3 border border-[#1F1F2E] rounded-md">
                      <div className={`w-1 self-stretch rounded-full ${overdue ? "bg-[#EF4444]" : "bg-[#EAB308]"}`}></div>
                      <div className="flex-1">
                        <div className="font-medium">{r.title}</div>
                        <div className="text-xs text-[#94A3B8]">{format(new Date(r.remind_at), "dd MMM, HH:mm")} {overdue && " · Overdue"}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      <RemDialog open={dialogOpen} onOpenChange={setDialogOpen} onCreated={load} defaultDate={selected} />
    </div>
  );
}

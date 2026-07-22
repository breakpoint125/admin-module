import React, { useEffect, useState } from "react";
import api from "@/lib/api";
import { ACTIVITIES, activityLabel, activityCount, fmtINR } from "@/lib/constants";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Plus, Trash2, Wrench, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";

function MaintDialog({ open, onOpenChange, onCreated }) {
  const [form, setForm] = useState({
    activity: "pool", unit_index: 0, title: "", description: "",
    scheduled_date: new Date().toISOString().slice(0, 10), cost: "", status: "pending",
  });

  useEffect(() => {
    if (open) setForm({ activity: "pool", unit_index: 0, title: "", description: "",
      scheduled_date: new Date().toISOString().slice(0, 10), cost: "", status: "pending" });
  }, [open]);

  const submit = async (e) => {
    e.preventDefault();
    try {
      await api.post("/maintenance", {
        ...form,
        cost: Number(form.cost || 0),
        unit_index: Number(form.unit_index),
        scheduled_date: new Date(form.scheduled_date).toISOString(),
      });
      toast.success("Maintenance logged");
      onCreated();
      onOpenChange(false);
    } catch (err) {
      toast.error("Failed to log");
    }
  };

  const units = activityCount(form.activity);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-[#14141A] border-[#1F1F2E] text-white">
        <DialogHeader><DialogTitle className="font-heading tracking-tight">Log Maintenance</DialogTitle></DialogHeader>
        <form onSubmit={submit} className="grid grid-cols-2 gap-4">
          <div className="col-span-2">
            <Label className="text-[#94A3B8]">Equipment</Label>
            <Select value={form.activity} onValueChange={(v) => setForm({ ...form, activity: v, unit_index: 0 })}>
              <SelectTrigger data-testid="maint-activity" className="bg-[#0A0A0E] border-[#1F1F2E]"><SelectValue /></SelectTrigger>
              <SelectContent className="bg-[#14141A] border-[#1F1F2E] text-white">
                {ACTIVITIES.map((a) => <SelectItem key={a.key} value={a.key}>{a.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          {units > 1 && (
            <div className="col-span-2">
              <Label className="text-[#94A3B8]">Unit</Label>
              <Select value={String(form.unit_index)} onValueChange={(v) => setForm({ ...form, unit_index: Number(v) })}>
                <SelectTrigger data-testid="maint-unit" className="bg-[#0A0A0E] border-[#1F1F2E]"><SelectValue /></SelectTrigger>
                <SelectContent className="bg-[#14141A] border-[#1F1F2E] text-white">
                  {Array.from({ length: units }).map((_, i) => (
                    <SelectItem key={i} value={String(i)}>#{i + 1}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <div className="col-span-2">
            <Label className="text-[#94A3B8]">Title</Label>
            <Input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })}
              data-testid="maint-title" className="bg-[#0A0A0E] border-[#1F1F2E]" />
          </div>
          <div>
            <Label className="text-[#94A3B8]">Scheduled Date</Label>
            <Input type="date" required value={form.scheduled_date}
              onChange={(e) => setForm({ ...form, scheduled_date: e.target.value })}
              data-testid="maint-date" className="bg-[#0A0A0E] border-[#1F1F2E]" />
          </div>
          <div>
            <Label className="text-[#94A3B8]">Cost (₹)</Label>
            <Input type="number" min="0" value={form.cost}
              onChange={(e) => setForm({ ...form, cost: e.target.value })}
              data-testid="maint-cost" className="bg-[#0A0A0E] border-[#1F1F2E]" />
          </div>
          <div className="col-span-2">
            <Label className="text-[#94A3B8]">Description</Label>
            <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="bg-[#0A0A0E] border-[#1F1F2E]" />
          </div>
          <DialogFooter className="col-span-2">
            <Button type="submit" data-testid="maint-submit-btn" className="bg-[#EAB308] hover:bg-[#FDE047] text-[#0A0A0E]">Save</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const statusColors = {
  pending: "bg-[#EAB308]/15 text-[#EAB308]",
  in_progress: "bg-[#3B82F6]/15 text-[#3B82F6]",
  completed: "bg-[#10B981]/15 text-[#10B981]",
};

export default function Maintenance() {
  const [items, setItems] = useState([]);
  const [dialogOpen, setDialogOpen] = useState(false);

  const load = () => api.get("/maintenance").then((r) => setItems(r.data));
  useEffect(() => { load(); }, []);

  const del = async (id) => {
    if (!confirm("Delete this record?")) return;
    await api.delete(`/maintenance/${id}`);
    toast.success("Deleted");
    load();
  };

  const setStatus = async (id, status) => {
    await api.patch(`/maintenance/${id}`, { status });
    load();
  };

  return (
    <div className="space-y-6" data-testid="maintenance-page">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-xs uppercase tracking-widest text-[#EAB308] mb-2">Ops</div>
          <h1 className="font-heading text-4xl font-bold tracking-tight">Maintenance</h1>
          <p className="text-sm text-[#94A3B8] mt-1">Track service, repairs and equipment health.</p>
        </div>
        <Button onClick={() => setDialogOpen(true)} data-testid="new-maint-btn"
          className="bg-[#EAB308] hover:bg-[#FDE047] text-[#0A0A0E]">
          <Plus className="w-4 h-4 mr-2" /> Log Task
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {items.length === 0 && (
          <div className="col-span-full text-center py-16 border border-dashed border-[#1F1F2E] rounded-lg text-[#94A3B8]">
            <Wrench className="w-8 h-8 mx-auto mb-3 opacity-40" />
            No maintenance logged yet
          </div>
        )}
        {items.map((m) => (
          <div key={m.id} className="bg-[#14141A] border border-[#1F1F2E] rounded-lg p-5 hover:-translate-y-0.5 hover:border-white/20 transition-all"
            data-testid={`maint-card-${m.id}`}>
            <div className="flex items-start justify-between mb-3">
              <div>
                <div className="text-[10px] uppercase tracking-widest text-[#94A3B8]">
                  {activityLabel(m.activity)}{activityCount(m.activity) > 1 && ` #${(m.unit_index || 0) + 1}`}
                </div>
                <div className="font-heading text-lg font-semibold tracking-tight mt-1">{m.title}</div>
              </div>
              <Badge className={`border-0 ${statusColors[m.status]}`}>{m.status.replace("_", " ")}</Badge>
            </div>
            {m.description && <p className="text-sm text-[#94A3B8] mb-3 line-clamp-2">{m.description}</p>}
            <div className="flex items-center justify-between text-xs text-[#94A3B8] mb-4">
              <span>{format(new Date(m.scheduled_date), "dd MMM yyyy")}</span>
              {m.cost > 0 && <span className="text-[#EAB308]">{fmtINR(m.cost)}</span>}
            </div>
            <div className="flex items-center gap-2">
              {m.status !== "completed" && (
                <>
                  {m.status === "pending" && (
                    <Button size="sm" variant="outline" onClick={() => setStatus(m.id, "in_progress")}
                      data-testid={`maint-start-${m.id}`}
                      className="border-[#1F1F2E] bg-transparent hover:bg-[#0A0A0E] text-[#3B82F6] hover:text-[#3B82F6]">
                      Start
                    </Button>
                  )}
                  <Button size="sm" onClick={() => setStatus(m.id, "completed")}
                    data-testid={`maint-complete-${m.id}`}
                    className="bg-[#10B981]/20 hover:bg-[#10B981]/30 text-[#10B981]">
                    <CheckCircle2 className="w-3 h-3 mr-1" /> Complete
                  </Button>
                </>
              )}
              <button onClick={() => del(m.id)} data-testid={`delete-maint-${m.id}`}
                className="ml-auto text-[#94A3B8] hover:text-[#EF4444]">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>

      <MaintDialog open={dialogOpen} onOpenChange={setDialogOpen} onCreated={load} />
    </div>
  );
}

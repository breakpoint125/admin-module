import React, { useEffect, useState } from "react";
import api from "@/lib/api";
import { ACTIVITIES, activityLabel, CATEGORIES, fmtINR } from "@/lib/constants";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Plus, Trash2, Pencil, TrendingUp, TrendingDown } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";
import TeamSessions from "@/components/finances/TeamSessions";
import PricingSettings from "@/components/finances/PricingSettings";

const NONE = "__none__";

function TxnDialog({ open, onOpenChange, editing, onSaved }) {
  const [form, setForm] = useState({
    type: "income",
    category: "Bookings",
    activity: "",
    amount: "",
    description: "",
    date: new Date().toISOString().slice(0, 10),
  });

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setForm({
        type: editing.type,
        category: editing.category,
        activity: editing.activity || "",
        amount: String(editing.amount),
        description: editing.description || "",
        date: new Date(editing.date).toISOString().slice(0, 10),
      });
    } else {
      setForm({
        type: "income",
        category: "Bookings",
        activity: "",
        amount: "",
        description: "",
        date: new Date().toISOString().slice(0, 10),
      });
    }
  }, [open, editing]);

  const submit = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        ...form,
        amount: Number(form.amount),
        date: new Date(form.date).toISOString(),
        activity: form.activity || null,
      };
      if (editing) {
        await api.patch(`/transactions/${editing.id}`, payload);
        toast.success("Transaction updated");
      } else {
        await api.post("/transactions", payload);
        toast.success("Transaction added");
      }
      onSaved();
      onOpenChange(false);
    } catch (err) {
      toast.error("Failed to save");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-[#14141A] border-[#1F1F2E] text-white">
        <DialogHeader>
          <DialogTitle className="font-heading tracking-tight">
            {editing ? "Edit Transaction" : "Add Transaction"}
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="grid grid-cols-2 gap-4">
          <div>
            <Label className="text-[#94A3B8]">Type</Label>
            <Select
              value={form.type}
              onValueChange={(v) =>
                setForm({
                  ...form,
                  type: v,
                  category: CATEGORIES[v][0],
                  activity: v === "expense" ? "" : form.activity,
                })
              }
            >
              <SelectTrigger
                data-testid="txn-type"
                className="bg-[#0A0A0E] border-[#1F1F2E]"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-[#14141A] border-[#1F1F2E] text-white">
                <SelectItem value="income">Income</SelectItem>
                <SelectItem value="expense">Expense</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-[#94A3B8]">Category</Label>
            <Select
              value={form.category}
              onValueChange={(v) => setForm({ ...form, category: v })}
            >
              <SelectTrigger
                data-testid="txn-category"
                className="bg-[#0A0A0E] border-[#1F1F2E]"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-[#14141A] border-[#1F1F2E] text-white">
                {CATEGORIES[form.type].map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="col-span-2">
            <Label className="text-[#94A3B8]">
              Activity{" "}
              {form.type === "expense"
                ? "(optional)"
                : "(recommended for income)"}
            </Label>
            <Select
              value={form.activity || NONE}
              onValueChange={(v) =>
                setForm({ ...form, activity: v === NONE ? "" : v })
              }
            >
              <SelectTrigger
                data-testid="txn-activity"
                className="bg-[#0A0A0E] border-[#1F1F2E]"
              >
                <SelectValue placeholder="No specific activity" />
              </SelectTrigger>
              <SelectContent className="bg-[#14141A] border-[#1F1F2E] text-white">
                <SelectItem value={NONE}>— None / General —</SelectItem>
                {ACTIVITIES.map((a) => (
                  <SelectItem key={a.key} value={a.key}>
                    {a.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-[#94A3B8]">Amount (₹)</Label>
            <Input
              type="number"
              min="0"
              required
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: e.target.value })}
              data-testid="txn-amount"
              className="bg-[#0A0A0E] border-[#1F1F2E]"
            />
          </div>
          <div>
            <Label className="text-[#94A3B8]">Date</Label>
            <Input
              type="date"
              required
              value={form.date}
              onChange={(e) => setForm({ ...form, date: e.target.value })}
              data-testid="txn-date"
              className="bg-[#0A0A0E] border-[#1F1F2E]"
            />
          </div>
          <div className="col-span-2">
            <Label className="text-[#94A3B8]">Description</Label>
            <Textarea
              value={form.description}
              onChange={(e) =>
                setForm({ ...form, description: e.target.value })
              }
              className="bg-[#0A0A0E] border-[#1F1F2E]"
            />
          </div>
          <DialogFooter className="col-span-2">
            <Button
              type="submit"
              data-testid="txn-submit-btn"
              className="bg-[#EAB308] hover:bg-[#FDE047] text-[#0A0A0E]"
            >
              {editing ? "Update" : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function Finances() {
  const [txns, setTxns] = useState([]);
  const [filter, setFilter] = useState("all");
  const [view, setView] = useState("ledger");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState(null);

  const load = () => api.get("/transactions").then((r) => setTxns(r.data));
  useEffect(() => {
    load();
  }, []);

  const del = async (id) => {
    if (!confirm("Delete this transaction?")) return;
    await api.delete(`/transactions/${id}`);
    toast.success("Deleted");
    load();
  };

  const filtered = txns.filter((t) => filter === "all" || t.type === filter);
  const totals = txns.reduce(
    (acc, t) => {
      if (t.type === "income") acc.income += t.amount;
      else acc.expense += t.amount;
      return acc;
    },
    { income: 0, expense: 0 },
  );

  const openEdit = (t) => {
    setEditing(t);
    setDialogOpen(true);
  };
  const openNew = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  return (
    <div className="space-y-6" data-testid="finances-page">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="text-xs uppercase tracking-widest text-[#EAB308] mb-2">
            Ledger
          </div>
          <h1 className="font-heading text-3xl sm:text-4xl font-bold tracking-tight">
            Income & Expenses
          </h1>
          <p className="text-sm text-[#94A3B8] mt-1">
            All financial transactions in one place.
          </p>
        </div>
        {view === "ledger" && (
          <Button
            onClick={openNew}
            data-testid="new-txn-btn"
            className="bg-[#EAB308] hover:bg-[#FDE047] text-[#0A0A0E] w-full sm:w-auto"
          >
            <Plus className="w-4 h-4 mr-2" /> Add Transaction
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6">
        <div className="bg-[#14141A] border border-[#1F1F2E] rounded-lg p-6">
          <div className="text-[11px] uppercase tracking-widest text-[#94A3B8] mb-2 flex items-center gap-2">
            <TrendingUp className="w-3 h-3" /> Total Income
          </div>
          <div className="font-heading text-3xl font-bold text-[#10B981]">
            {fmtINR(totals.income)}
          </div>
        </div>
        <div className="bg-[#14141A] border border-[#1F1F2E] rounded-lg p-6">
          <div className="text-[11px] uppercase tracking-widest text-[#94A3B8] mb-2 flex items-center gap-2">
            <TrendingDown className="w-3 h-3" /> Total Expenses
          </div>
          <div className="font-heading text-3xl font-bold text-[#EF4444]">
            {fmtINR(totals.expense)}
          </div>
        </div>
        <div className="bg-[#14141A] border border-[#1F1F2E] rounded-lg p-6">
          <div className="text-[11px] uppercase tracking-widest text-[#94A3B8] mb-2">
            Net
          </div>
          <div
            className={`font-heading text-3xl font-bold ${totals.income - totals.expense >= 0 ? "text-[#EAB308]" : "text-[#EF4444]"}`}
          >
            {fmtINR(totals.income - totals.expense)}
          </div>
        </div>
      </div>

      <Tabs value={view} onValueChange={setView}>
        <TabsList className="bg-[#14141A] border border-[#1F1F2E] w-full sm:w-auto overflow-x-auto justify-start">
          <TabsTrigger
            value="ledger"
            data-testid="view-ledger"
            className="data-[state=active]:bg-[#EAB308] data-[state=active]:text-[#0A0A0E] whitespace-nowrap"
          >
            Ledger
          </TabsTrigger>
          <TabsTrigger
            value="teams"
            data-testid="view-teams"
            className="data-[state=active]:bg-[#EAB308] data-[state=active]:text-[#0A0A0E] whitespace-nowrap"
          >
            Team Sessions
          </TabsTrigger>
          <TabsTrigger
            value="pricing"
            data-testid="view-pricing"
            className="data-[state=active]:bg-[#EAB308] data-[state=active]:text-[#0A0A0E] whitespace-nowrap"
          >
            Pricing Settings
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {view === "ledger" && (
        <>
          <Tabs value={filter} onValueChange={setFilter}>
            <TabsList className="bg-[#14141A] border border-[#1F1F2E] w-full sm:w-auto overflow-x-auto justify-start">
              <TabsTrigger
                value="all"
                data-testid="filter-all"
                className="data-[state=active]:bg-[#EAB308] data-[state=active]:text-[#0A0A0E] whitespace-nowrap"
              >
                All
              </TabsTrigger>
              <TabsTrigger
                value="income"
                data-testid="filter-income"
                className="data-[state=active]:bg-[#EAB308] data-[state=active]:text-[#0A0A0E] whitespace-nowrap"
              >
                Income
              </TabsTrigger>
              <TabsTrigger
                value="expense"
                data-testid="filter-expense"
                className="data-[state=active]:bg-[#EAB308] data-[state=active]:text-[#0A0A0E] whitespace-nowrap"
              >
                Expenses
              </TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="bg-[#14141A] border border-[#1F1F2E] rounded-lg overflow-x-auto">
            <table className="w-full text-sm min-w-[720px]">
              <thead className="text-[11px] uppercase tracking-widest text-[#94A3B8] border-b border-[#1F1F2E]">
                <tr>
                  <th className="text-left px-6 py-3">Date</th>
                  <th className="text-left px-6 py-3">Type</th>
                  <th className="text-left px-6 py-3">Category</th>
                  <th className="text-left px-6 py-3">Activity</th>
                  <th className="text-left px-6 py-3">Description</th>
                  <th className="text-right px-6 py-3">Amount</th>
                  <th className="text-right px-6 py-3"></th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 && (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-6 py-12 text-center text-[#94A3B8]"
                    >
                      No transactions yet
                    </td>
                  </tr>
                )}
                {filtered.map((t) => (
                  <tr
                    key={t.id}
                    className="border-b border-[#1F1F2E] last:border-0 hover:bg-[#0A0A0E]/40"
                    data-testid={`txn-row-${t.id}`}
                  >
                    <td className="px-6 py-3">
                      {format(new Date(t.date), "dd MMM yyyy")}
                    </td>
                    <td className="px-6 py-3">
                      <Badge
                        variant="outline"
                        className={`border-0 ${t.type === "income" ? "bg-[#10B981]/15 text-[#10B981]" : "bg-[#EF4444]/15 text-[#EF4444]"}`}
                      >
                        {t.type}
                      </Badge>
                    </td>
                    <td className="px-6 py-3">{t.category}</td>
                    <td className="px-6 py-3 text-[#94A3B8]">
                      {t.activity ? (
                        <Badge
                          variant="outline"
                          className="border-[#1F1F2E] bg-[#EAB308]/10 text-[#EAB308]"
                        >
                          {activityLabel(t.activity)}
                        </Badge>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-6 py-3 text-[#94A3B8] max-w-xs truncate">
                      {t.description || "—"}
                    </td>
                    <td
                      className={`px-6 py-3 text-right font-medium ${t.type === "income" ? "text-[#10B981]" : "text-[#EF4444]"}`}
                    >
                      {t.type === "income" ? "+" : "-"}
                      {fmtINR(t.amount)}
                    </td>
                    <td className="px-6 py-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => openEdit(t)}
                          data-testid={`edit-txn-${t.id}`}
                          className="text-[#94A3B8] hover:text-white"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => del(t.id)}
                          data-testid={`delete-txn-${t.id}`}
                          className="text-[#94A3B8] hover:text-[#EF4444]"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {view === "teams" && <TeamSessions onTeamEnded={load} />}
      {view === "pricing" && <PricingSettings />}

      <TxnDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        editing={editing}
        onSaved={load}
      />
    </div>
  );
}

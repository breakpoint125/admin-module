import React, { useEffect, useMemo, useState } from "react";
import api from "@/lib/api";
import { fmtINR, activityLabel } from "@/lib/constants";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Search, Gift, Wallet } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";

function balanceLabel(balance) {
  if (!balance) return <span className="text-[#94A3B8]">Settled</span>;
  return balance > 0 ? (
    <span className="text-[#EF4444]">{fmtINR(balance)} owed to us</span>
  ) : (
    <span className="text-[#10B981]">{fmtINR(-balance)} owed by us</span>
  );
}

function CustomerDetailDialog({ open, onOpenChange, customer, onChanged }) {
  const [redeemPoints, setRedeemPoints] = useState("");
  const [redeemNote, setRedeemNote] = useState("");
  const [settleAmount, setSettleAmount] = useState("");
  const [settleNote, setSettleNote] = useState("");

  useEffect(() => {
    if (open) {
      setRedeemPoints("");
      setRedeemNote("");
      setSettleAmount("");
      setSettleNote("");
    }
  }, [open]);

  if (!customer) return null;

  const redeem = async (e) => {
    e.preventDefault();
    try {
      await api.post(`/customers/${customer.phone}/redeem`, {
        points: Number(redeemPoints),
        note: redeemNote,
      });
      toast.success("Points redeemed");
      onChanged();
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Failed to redeem points");
    }
  };

  const settle = async (e) => {
    e.preventDefault();
    try {
      await api.post(`/customers/${customer.phone}/settle-balance`, {
        amount: Number(settleAmount),
        note: settleNote,
      });
      toast.success("Balance updated");
      onChanged();
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Failed to settle balance");
    }
  };

  const activityEntries = Object.entries(customer.time_by_activity || {});

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-[#14141A] border-[#1F1F2E] text-white max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-heading tracking-tight">
            {customer.name}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4 text-sm">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="text-[#94A3B8] text-xs">Phone</div>
              <div>{customer.phone}</div>
            </div>
            <div>
              <div className="text-[#94A3B8] text-xs">Email</div>
              <div>{customer.email || "—"}</div>
            </div>
            <div>
              <div className="text-[#94A3B8] text-xs">Days Visited</div>
              <div>{customer.total_visits}</div>
            </div>
            <div>
              <div className="text-[#94A3B8] text-xs">Total Revenue</div>
              <div>{fmtINR(customer.total_revenue)}</div>
            </div>
            <div>
              <div className="text-[#94A3B8] text-xs">Loyalty Points</div>
              <div>{customer.loyalty_points}</div>
            </div>
            <div>
              <div className="text-[#94A3B8] text-xs">Balance</div>
              <div>{balanceLabel(customer.balance)}</div>
            </div>
          </div>

          {activityEntries.length > 0 && (
            <div>
              <div className="text-[#94A3B8] text-xs uppercase tracking-widest mb-2">
                Time Spent
              </div>
              <div className="space-y-1">
                {activityEntries.map(([key, minutes]) => (
                  <div key={key} className="flex items-center justify-between">
                    <span>{activityLabel(key)}</span>
                    <span className="text-[#94A3B8]">
                      {Math.round(minutes)} min
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <form
            onSubmit={redeem}
            className="border-t border-[#1F1F2E] pt-3 space-y-2"
          >
            <div className="text-[#94A3B8] text-xs uppercase tracking-widest flex items-center gap-1.5">
              <Gift className="w-3.5 h-3.5" /> Redeem Loyalty Points
            </div>
            <div className="flex gap-2">
              <Input
                type="number"
                min="1"
                max={customer.loyalty_points}
                placeholder="Points"
                value={redeemPoints}
                onChange={(e) => setRedeemPoints(e.target.value)}
                data-testid="redeem-points-input"
                className="bg-[#0A0A0E] border-[#1F1F2E]"
              />
              <Input
                placeholder="Note (optional)"
                value={redeemNote}
                onChange={(e) => setRedeemNote(e.target.value)}
                className="bg-[#0A0A0E] border-[#1F1F2E]"
              />
              <Button
                type="submit"
                disabled={
                  !redeemPoints ||
                  Number(redeemPoints) <= 0 ||
                  Number(redeemPoints) > customer.loyalty_points
                }
                data-testid="redeem-points-submit"
                className="bg-[#EAB308] hover:bg-[#FDE047] text-[#0A0A0E] disabled:opacity-30 shrink-0"
              >
                Redeem
              </Button>
            </div>
          </form>

          {customer.balance !== 0 && (
            <form onSubmit={settle} className="border-t border-[#1F1F2E] pt-3 space-y-2">
              <div className="text-[#94A3B8] text-xs uppercase tracking-widest flex items-center gap-1.5">
                <Wallet className="w-3.5 h-3.5" /> Settle Balance
              </div>
              <div className="flex gap-2">
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="Amount"
                  value={settleAmount}
                  onChange={(e) => setSettleAmount(e.target.value)}
                  data-testid="settle-amount-input"
                  className="bg-[#0A0A0E] border-[#1F1F2E]"
                />
                <Input
                  placeholder="Note (optional)"
                  value={settleNote}
                  onChange={(e) => setSettleNote(e.target.value)}
                  className="bg-[#0A0A0E] border-[#1F1F2E]"
                />
                <Button
                  type="submit"
                  disabled={!settleAmount || Number(settleAmount) <= 0}
                  data-testid="settle-amount-submit"
                  className="bg-[#EAB308] hover:bg-[#FDE047] text-[#0A0A0E] disabled:opacity-30 shrink-0"
                >
                  Settle
                </Button>
              </div>
            </form>
          )}

          {customer.redemptions?.length > 0 && (
            <div className="border-t border-[#1F1F2E] pt-3">
              <div className="text-[#94A3B8] text-xs uppercase tracking-widest mb-2">
                History
              </div>
              <div className="space-y-1 max-h-32 overflow-y-auto">
                {customer.redemptions
                  .slice()
                  .reverse()
                  .map((r, i) => (
                    <div key={i} className="text-xs text-[#94A3B8] flex justify-between gap-2">
                      <span className="truncate">
                        {r.points > 0 ? `Redeemed ${r.points} pts` : "Balance settled"}
                        {r.note ? ` · ${r.note}` : ""}
                      </span>
                      <span className="shrink-0">
                        {format(new Date(r.redeemed_at), "dd MMM, h:mm a")}
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="border-[#1F1F2E] bg-transparent text-white hover:bg-[#0A0A0E]"
          >
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function Customers() {
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(null);
  const [detailOpen, setDetailOpen] = useState(false);

  const load = () => api.get("/customers").then((r) => setCustomers(r.data));
  useEffect(() => {
    load();
  }, []);

  const openDetail = async (c) => {
    const fresh = (await api.get(`/customers/${c.phone}`)).data;
    setSelected(fresh);
    setDetailOpen(true);
  };

  const refreshSelected = async () => {
    if (!selected) return;
    const fresh = (await api.get(`/customers/${selected.phone}`)).data;
    setSelected(fresh);
    load();
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) => c.name?.toLowerCase().includes(q) || c.phone?.includes(q),
    );
  }, [customers, search]);

  return (
    <div className="space-y-6" data-testid="customers-page">
      <div>
        <div className="text-xs uppercase tracking-widest text-[#EAB308] mb-2">
          Loyalty
        </div>
        <h1 className="font-heading text-3xl sm:text-4xl font-bold tracking-tight">
          Customers
        </h1>
        <p className="text-sm text-[#94A3B8] mt-1">
          Every customer's visits, spend, and loyalty points in one place.
        </p>
      </div>

      <div className="relative max-w-sm">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
        <Input
          placeholder="Search by name or phone"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          data-testid="customer-search"
          className="bg-[#14141A] border-[#1F1F2E] pl-9"
        />
      </div>

      <div className="bg-[#14141A] border border-[#1F1F2E] rounded-lg overflow-x-auto">
        <table className="w-full text-sm min-w-[900px]">
          <thead className="text-[11px] uppercase tracking-widest text-[#94A3B8] border-b border-[#1F1F2E]">
            <tr>
              <th className="text-left px-6 py-3">Name</th>
              <th className="text-left px-6 py-3">Phone</th>
              <th className="text-left px-6 py-3">Visits</th>
              <th className="text-right px-6 py-3">Total Revenue</th>
              <th className="text-right px-6 py-3">Points</th>
              <th className="text-right px-6 py-3">Balance</th>
              <th className="text-right px-6 py-3">Last Visit</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 && (
              <tr>
                <td colSpan={7} className="px-6 py-12 text-center text-[#94A3B8]">
                  No customers yet
                </td>
              </tr>
            )}
            {filtered.map((c) => (
              <tr
                key={c.id}
                onClick={() => openDetail(c)}
                data-testid={`customer-row-${c.phone}`}
                className="border-b border-[#1F1F2E] last:border-0 hover:bg-[#0A0A0E]/40 cursor-pointer"
              >
                <td className="px-6 py-3">{c.name}</td>
                <td className="px-6 py-3 text-[#94A3B8]">{c.phone}</td>
                <td className="px-6 py-3">{c.total_visits}</td>
                <td className="px-6 py-3 text-right">{fmtINR(c.total_revenue)}</td>
                <td className="px-6 py-3 text-right">
                  <Badge
                    variant="outline"
                    className="border-[#1F1F2E] bg-[#EAB308]/10 text-[#EAB308]"
                  >
                    {c.loyalty_points}
                  </Badge>
                </td>
                <td className="px-6 py-3 text-right">{balanceLabel(c.balance)}</td>
                <td className="px-6 py-3 text-right text-[#94A3B8]">
                  {c.last_visit_at
                    ? format(new Date(c.last_visit_at), "dd MMM yyyy")
                    : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <CustomerDetailDialog
        open={detailOpen}
        onOpenChange={setDetailOpen}
        customer={selected}
        onChanged={refreshSelected}
      />
    </div>
  );
}

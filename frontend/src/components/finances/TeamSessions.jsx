import React, { useEffect, useMemo, useState } from "react";
import api from "@/lib/api";
import {
  fmtINR,
  activityCount,
  activityLabel,
  bookingActivities,
  isValidIndianPhone,
} from "@/lib/constants";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Plus, Play, Square, Users, CircleX } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";

// PS5 controller count is a fixed hardware limit (not inventory); RC quantities are capped
// by physical unit count from the Bookings activity config.
const QTY_MAX = {
  ps5: 4,
  rc_drift: activityCount("rc_drift"),
  rc_construction: activityCount("rc_construction"),
};

const fmtTime = (iso) => (iso ? format(new Date(iso), "h:mm a") : "—");

const round2 = (n) => Math.round(n * 100) / 100;

const fmtElapsed = (seconds) => {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
};

const sessionConfigLabel = (session, rule) => {
  if (!rule) return "";
  if (rule.rate_type === "tiered_qty") {
    const unit =
      rule.key === "ps5"
        ? "Controller"
        : rule.key === "rc_construction"
          ? "Vehicle"
          : "Car";
    return `${session.quantity} ${unit}${session.quantity === 1 ? "" : "s"}`;
  }
  if (rule.rate_type === "per_model") {
    return (session.models || [])
      .map((m) => {
        const modelDef = rule.models.find((rm) => rm.key === m.key);
        return `${m.qty}× ${modelDef?.label || m.key}`;
      })
      .join(", ");
  }
  return "";
};

const NO_BOOKING = "__none__";

function bookingOptionLabel(b) {
  const acts = bookingActivities(b)
    .map((a) => activityLabel(a))
    .join(", ");
  return `${b.customer_name} · ${format(new Date(b.start_time), "d MMM, h:mm a")} · ${acts}`;
}

function NewTeamDialog({ open, onOpenChange, bookings, onCreated }) {
  const [name, setName] = useState("");
  const [players, setPlayers] = useState("");
  const [bookingId, setBookingId] = useState(NO_BOOKING);
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");

  useEffect(() => {
    if (open) {
      setName("");
      setPlayers("");
      setBookingId(NO_BOOKING);
      setPhone("");
      setEmail("");
    }
  }, [open]);

  const selectBooking = (id) => {
    setBookingId(id);
    if (id !== NO_BOOKING) {
      const b = bookings.find((bk) => bk.id === id);
      if (b) {
        setName(b.customer_name);
        setPhone(b.customer_phone);
      }
    }
  };

  const phoneValid = isValidIndianPhone(phone);
  const canSubmit = phone.length > 0 && phoneValid;

  const submit = async (e) => {
    e.preventDefault();
    if (!canSubmit) return;
    try {
      await api.post("/teams", {
        name: name || undefined,
        num_players: players ? Number(players) : undefined,
        booking_id: bookingId !== NO_BOOKING ? bookingId : undefined,
        customer_phone: phone,
        customer_email: email || undefined,
      });
      toast.success("Team created");
      onCreated();
      onOpenChange(false);
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Failed to create team");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-[#14141A] border-[#1F1F2E] text-white">
        <DialogHeader>
          <DialogTitle className="font-heading tracking-tight">
            New Team
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div>
            <Label className="text-[#94A3B8]">Link a Booking (optional)</Label>
            <Select value={bookingId} onValueChange={selectBooking}>
              <SelectTrigger
                data-testid="new-team-booking"
                className="bg-[#0A0A0E] border-[#1F1F2E]"
              >
                <SelectValue placeholder="No booking" />
              </SelectTrigger>
              <SelectContent className="bg-[#14141A] border-[#1F1F2E] text-white">
                <SelectItem value={NO_BOOKING}>— No booking —</SelectItem>
                {bookings.map((b) => (
                  <SelectItem key={b.id} value={b.id}>
                    {bookingOptionLabel(b)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-[#94A3B8]">Team Name (optional)</Label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Team A"
              className="bg-[#0A0A0E] border-[#1F1F2E]"
              data-testid="new-team-name"
            />
          </div>
          <div>
            <Label className="text-[#94A3B8]">Mobile Number</Label>
            <Input
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="98765 43210"
              className="bg-[#0A0A0E] border-[#1F1F2E]"
              data-testid="new-team-phone"
            />
            {phone.length > 0 && !phoneValid && (
              <p className="text-xs text-[#EF4444] mt-1">
                Enter a valid 10-digit Indian mobile number
              </p>
            )}
          </div>
          <div>
            <Label className="text-[#94A3B8]">Email (optional)</Label>
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="bg-[#0A0A0E] border-[#1F1F2E]"
              data-testid="new-team-email"
            />
          </div>
          <div>
            <Label className="text-[#94A3B8]">
              Number of Players (optional)
            </Label>
            <Input
              type="number"
              min="1"
              value={players}
              onChange={(e) => setPlayers(e.target.value)}
              className="bg-[#0A0A0E] border-[#1F1F2E]"
              data-testid="new-team-players"
            />
          </div>
          <DialogFooter>
            <Button
              type="submit"
              disabled={!canSubmit}
              data-testid="new-team-submit"
              className="bg-[#EAB308] hover:bg-[#FDE047] text-[#0A0A0E] disabled:opacity-30"
            >
              Create Team
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function AddGameDialog({ open, onOpenChange, teamId, pricingRules, onAdded }) {
  const [activity, setActivity] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [modelQtys, setModelQtys] = useState({});

  const rule = pricingRules.find((r) => r.key === activity);

  useEffect(() => {
    if (!open) return;
    setActivity(pricingRules[0]?.key || "");
    setQuantity(1);
    setModelQtys({});
  }, [open, pricingRules]);

  useEffect(() => {
    setQuantity(1);
    setModelQtys({});
  }, [activity]);

  const canSubmit =
    rule &&
    (rule.rate_type === "flat" ||
      (rule.rate_type === "tiered_qty" && quantity >= 1) ||
      (rule.rate_type === "per_model" &&
        Object.values(modelQtys).some((q) => Number(q) > 0)));

  const submit = async (e) => {
    e.preventDefault();
    if (!rule) return;
    try {
      const payload = { activity: rule.key };
      if (rule.rate_type === "tiered_qty") payload.quantity = Number(quantity);
      if (rule.rate_type === "per_model") {
        payload.models = Object.entries(modelQtys)
          .filter(([, q]) => Number(q) > 0)
          .map(([key, q]) => ({ key, qty: Number(q) }));
      }
      await api.post(`/teams/${teamId}/sessions`, payload);
      toast.success("Game added");
      onAdded();
      onOpenChange(false);
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Failed to add game");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-[#14141A] border-[#1F1F2E] text-white">
        <DialogHeader>
          <DialogTitle className="font-heading tracking-tight">
            Add Game
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div>
            <Label className="text-[#94A3B8]">Game Type</Label>
            <Select value={activity} onValueChange={setActivity}>
              <SelectTrigger
                data-testid="session-activity"
                className="bg-[#0A0A0E] border-[#1F1F2E]"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-[#14141A] border-[#1F1F2E] text-white">
                {pricingRules.map((r) => (
                  <SelectItem key={r.key} value={r.key}>
                    {r.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {rule?.rate_type === "tiered_qty" && (
            <div>
              <Label className="text-[#94A3B8]">
                Quantity (
                {rule.key === "ps5"
                  ? "Controllers"
                  : rule.key === "rc_construction"
                    ? "Vehicles"
                    : "Cars"}
                )
              </Label>
              <Input
                type="number"
                min="1"
                max={QTY_MAX[rule.key] || 10}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                data-testid="session-quantity"
                className="bg-[#0A0A0E] border-[#1F1F2E]"
              />
            </div>
          )}

          {rule?.rate_type === "per_model" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {rule.models.map((m) => (
                <div key={m.key}>
                  <Label className="text-[#94A3B8]">{m.label}</Label>
                  <Input
                    type="number"
                    min="0"
                    value={modelQtys[m.key] || ""}
                    onChange={(e) =>
                      setModelQtys({ ...modelQtys, [m.key]: e.target.value })
                    }
                    placeholder="0"
                    className="bg-[#0A0A0E] border-[#1F1F2E]"
                    data-testid={`session-model-${m.key}`}
                  />
                </div>
              ))}
            </div>
          )}

          <DialogFooter>
            <Button
              type="submit"
              disabled={!canSubmit}
              data-testid="session-submit"
              className="bg-[#EAB308] hover:bg-[#FDE047] text-[#0A0A0E] disabled:opacity-30"
            >
              Add Game
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function SessionRow({ session, rule, teamId, now, onChange }) {
  const start = async () => {
    try {
      await api.patch(`/teams/${teamId}/sessions/${session.id}/start`);
      onChange();
    } catch {
      toast.error("Failed to start session");
    }
  };

  const stop = async () => {
    try {
      await api.patch(`/teams/${teamId}/sessions/${session.id}/stop`);
      toast.success("Session stopped");
      onChange();
    } catch {
      toast.error("Failed to stop session");
    }
  };

  const remove = async () => {
    try {
      await api.delete(`/teams/${teamId}/sessions/${session.id}`);
      toast.success("Game removed");
      onChange();
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Failed to remove game");
    }
  };

  const configLabel = sessionConfigLabel(session, rule);

  return (
    <div
      className="border-t border-[#1F1F2E] pt-3 first:border-0 first:pt-0"
      data-testid={`session-row-${session.id}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="font-medium">{rule?.label || session.activity}</div>
          {configLabel && (
            <div className="text-xs text-[#94A3B8]">{configLabel}</div>
          )}
        </div>

        {session.status === "pending" && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              size="sm"
              onClick={start}
              data-testid={`session-start-${session.id}`}
              className="bg-[#10B981] hover:bg-[#10B981]/80 text-white"
            >
              <Play className="w-3.5 h-3.5 mr-1.5" /> Start
            </Button>
            <button
              type="button"
              onClick={remove}
              data-testid={`session-remove-${session.id}`}
              className="text-[#EF4444] hover:text-[#EF4444]/70"
              aria-label="Remove game"
            >
              <CircleX />
            </button>
          </div>
        )}

        {session.status === "active" && (
          <div className="flex items-center gap-3">
            <span
              className="font-mono text-[#EAB308] text-sm"
              data-testid={`session-timer-${session.id}`}
            >
              {fmtElapsed(
                (now - new Date(session.start_time).getTime()) / 1000,
              )}
            </span>
            <Button
              size="sm"
              onClick={stop}
              data-testid={`session-stop-${session.id}`}
              className="bg-[#EF4444] hover:bg-[#EF4444]/80 text-white"
            >
              <Square className="w-3.5 h-3.5 mr-1.5" /> Stop
            </Button>
          </div>
        )}

        {session.status === "completed" && (
          <div className="font-heading font-bold text-[#10B981]">
            {fmtINR(session.amount)}
          </div>
        )}
      </div>

      {session.status === "completed" && (
        <div className="text-xs text-[#94A3B8] mt-1 flex flex-wrap gap-x-4 gap-y-1">
          <span>Start: {fmtTime(session.start_time)}</span>
          <span>Stop: {fmtTime(session.stop_time)}</span>
          <span>Duration: {Math.round(session.duration_minutes)} min</span>
        </div>
      )}
    </div>
  );
}

function EndTeamDialog({ open, onOpenChange, team, amountDue, onEnded }) {
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [amountPaid, setAmountPaid] = useState("");
  const [balanceSettled, setBalanceSettled] = useState(true);

  useEffect(() => {
    if (open) {
      setPaymentMethod("cash");
      setAmountPaid(String(amountDue));
      setBalanceSettled(true);
    }
  }, [open, amountDue]);

  const balance = round2(amountDue - (Number(amountPaid) || 0));

  const submit = async (e) => {
    e.preventDefault();
    try {
      await api.post(`/teams/${team.id}/end`, {
        payment_method: paymentMethod,
        amount_paid: Number(amountPaid) || 0,
        balance_settled: balance === 0 ? true : balanceSettled,
      });
      toast.success("Team session ended");
      onEnded();
      onOpenChange(false);
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Failed to end team");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-[#14141A] border-[#1F1F2E] text-white">
        <DialogHeader>
          <DialogTitle className="font-heading tracking-tight">
            End {team.name || "Team"}
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="flex items-center justify-between text-sm">
            <span className="text-[#94A3B8]">Amount Due</span>
            <span className="font-heading text-lg font-bold text-[#EAB308]">
              {fmtINR(amountDue)}
            </span>
          </div>
          <div>
            <Label className="text-[#94A3B8]">Payment Method</Label>
            <Select value={paymentMethod} onValueChange={setPaymentMethod}>
              <SelectTrigger
                data-testid="end-team-payment-method"
                className="bg-[#0A0A0E] border-[#1F1F2E]"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-[#14141A] border-[#1F1F2E] text-white">
                <SelectItem value="cash">Cash</SelectItem>
                <SelectItem value="upi">UPI</SelectItem>
                <SelectItem value="card">Card</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-[#94A3B8]">Amount Given</Label>
            <Input
              type="number"
              min="0"
              step="0.01"
              value={amountPaid}
              onChange={(e) => setAmountPaid(e.target.value)}
              data-testid="end-team-amount-paid"
              className="bg-[#0A0A0E] border-[#1F1F2E]"
            />
          </div>
          <div className="flex items-center justify-between text-sm">
            <span className="text-[#94A3B8]">Balance</span>
            <span
              className={`font-medium ${balance > 0 ? "text-[#EF4444]" : balance < 0 ? "text-[#10B981]" : "text-[#94A3B8]"}`}
              data-testid="end-team-balance"
            >
              {balance === 0
                ? "Settled"
                : balance > 0
                  ? `${fmtINR(balance)} owed by customer`
                  : `${fmtINR(-balance)} owed to customer`}
            </span>
          </div>
          {balance !== 0 && (
            <label className="flex items-center gap-2 text-sm text-[#94A3B8]">
              <input
                type="checkbox"
                checked={balanceSettled}
                onChange={(e) => setBalanceSettled(e.target.checked)}
                data-testid="end-team-balance-settled"
              />
              Balance settled now (won't carry over to the customer record)
            </label>
          )}
          <DialogFooter>
            <Button
              type="submit"
              data-testid="end-team-submit"
              className="bg-[#EAB308] hover:bg-[#FDE047] text-[#0A0A0E]"
            >
              End Team
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function TeamCard({ team, pricingRules, now, onChange, onTeamEnded }) {
  const [addOpen, setAddOpen] = useState(false);
  const [endOpen, setEndOpen] = useState(false);
  const hasOpenSessions = team.sessions.some(
    (s) => s.status === "pending" || s.status === "active",
  );
  const total = team.sessions
    .filter((s) => s.status === "completed")
    .reduce((a, s) => a + s.amount, 0);
  const amountDue = round2(total - (team.advance_amount || 0));

  return (
    <div
      className="bg-[#14141A] border border-[#1F1F2E] rounded-lg p-6 space-y-4"
      data-testid={`team-card-${team.id}`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="font-heading text-lg font-bold tracking-tight">
            {team.name || `Team ${team.id.slice(-4).toUpperCase()}`}
          </div>
          <div className="flex items-center gap-2 mt-1">
            <Badge
              variant="outline"
              className="border-0 bg-[#10B981]/15 text-[#10B981]"
            >
              Active
            </Badge>
            {team.num_players && (
              <span className="text-xs text-[#94A3B8] flex items-center gap-1">
                <Users className="w-3 h-3" /> {team.num_players}
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setAddOpen(true)}
            data-testid={`add-game-${team.id}`}
            className="border-[#1F1F2E] bg-transparent text-white hover:bg-[#0A0A0E] flex-1 sm:flex-none"
          >
            <Plus className="w-3.5 h-3.5 mr-1.5" /> Add Game
          </Button>
          <Button
            size="sm"
            onClick={() => setEndOpen(true)}
            disabled={hasOpenSessions}
            title={
              hasOpenSessions ? "Stop all sessions before ending the team" : ""
            }
            data-testid={`end-team-${team.id}`}
            className="bg-[#EAB308] hover:bg-[#FDE047] text-[#0A0A0E] disabled:opacity-30 flex-1 sm:flex-none"
          >
            End Team
          </Button>
        </div>
      </div>

      {team.sessions.length === 0 ? (
        <div className="text-sm text-[#94A3B8]">No games added yet</div>
      ) : (
        <div className="space-y-3">
          {team.sessions.map((s) => (
            <SessionRow
              key={s.id}
              session={s}
              rule={pricingRules.find((r) => r.key === s.activity)}
              teamId={team.id}
              now={now}
              onChange={onChange}
            />
          ))}
        </div>
      )}

      {total > 0 && (
        <div className="border-t border-[#1F1F2E] pt-3 space-y-1">
          {team.advance_amount > 0 && (
            <>
              <div className="flex items-center justify-between text-sm text-[#94A3B8]">
                <div>Total</div>
                <div>{fmtINR(total)}</div>
              </div>
              <div className="flex items-center justify-between text-sm text-[#94A3B8]">
                <div>Advance Paid</div>
                <div>-{fmtINR(team.advance_amount)}</div>
              </div>
            </>
          )}
          <div className="flex items-center justify-between">
            <div className="text-xs uppercase tracking-widest text-[#94A3B8]">
              {team.advance_amount > 0 ? "Amount Due" : "Total"}
            </div>
            <div className="font-heading text-xl font-bold text-[#EAB308]">
              {fmtINR(total - (team.advance_amount || 0))}
            </div>
          </div>
        </div>
      )}

      <AddGameDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        teamId={team.id}
        pricingRules={pricingRules}
        onAdded={onChange}
      />
      <EndTeamDialog
        open={endOpen}
        onOpenChange={setEndOpen}
        team={team}
        amountDue={amountDue}
        onEnded={() => {
          onChange();
          onTeamEnded?.();
        }}
      />
    </div>
  );
}

function CompletedTeamRow({ team, pricingRules }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div
      className="border-b border-[#1F1F2E] last:border-0"
      data-testid={`completed-team-${team.id}`}
    >
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-3 hover:bg-[#0A0A0E]/40 text-left"
      >
        <div>
          <div className="font-medium">
            {team.name || `Team ${team.id.slice(-4).toUpperCase()}`}
          </div>
          <div className="text-xs text-[#94A3B8] flex items-center gap-2">
            {team.ended_at
              ? format(new Date(team.ended_at), "dd MMM yyyy, h:mm a")
              : ""}
            {team.payment_method && (
              <Badge
                variant="outline"
                className="border-[#1F1F2E] bg-[#0A0A0E] text-[#94A3B8] uppercase text-[9px]"
              >
                {team.payment_method}
              </Badge>
            )}
          </div>
        </div>
        <div className="text-right">
          <div className="font-heading font-bold text-[#10B981]">
            {fmtINR(
              team.advance_amount > 0 ? team.amount_due : team.total_amount,
            )}
          </div>
          {team.advance_amount > 0 && (
            <div className="text-[10px] text-[#94A3B8]">
              of {fmtINR(team.total_amount)}
            </div>
          )}
          {team.balance !== 0 && !team.balance_settled && (
            <div
              className={`text-[10px] ${team.balance > 0 ? "text-[#EF4444]" : "text-[#10B981]"}`}
            >
              {team.balance > 0
                ? `${fmtINR(team.balance)} owed by customer`
                : `${fmtINR(-team.balance)} owed to customer`}
            </div>
          )}
        </div>
      </button>
      {expanded && (
        <div className="px-4 sm:px-6 pb-4 space-y-2">
          {team.sessions
            .filter((s) => s.status === "completed")
            .map((s) => {
              const rule = pricingRules.find((r) => r.key === s.activity);
              return (
                <div
                  key={s.id}
                  className="flex items-center justify-between text-sm text-[#94A3B8]"
                >
                  <span>
                    {rule?.label || s.activity}{" "}
                    {sessionConfigLabel(s, rule) &&
                      `· ${sessionConfigLabel(s, rule)}`}
                  </span>
                  <span>{fmtINR(s.amount)}</span>
                </div>
              );
            })}
          {team.advance_amount > 0 && (
            <div className="border-t border-[#1F1F2E] pt-2 mt-2 space-y-1 text-sm">
              <div className="flex items-center justify-between text-[#94A3B8]">
                <span>Total</span>
                <span>{fmtINR(team.total_amount)}</span>
              </div>
              <div className="flex items-center justify-between text-[#94A3B8]">
                <span>Advance Paid</span>
                <span>-{fmtINR(team.advance_amount)}</span>
              </div>
              <div className="flex items-center justify-between font-medium text-white">
                <span>Amount Due</span>
                <span>{fmtINR(team.amount_due)}</span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function TeamSessions({ onTeamEnded }) {
  const [teams, setTeams] = useState([]);
  const [pricingRules, setPricingRules] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [newTeamOpen, setNewTeamOpen] = useState(false);
  const [now, setNow] = useState(Date.now());

  const load = () => api.get("/teams").then((r) => setTeams(r.data));
  const loadBookings = () =>
    api
      .get("/bookings")
      .then((r) =>
        setBookings(
          r.data
            .filter((b) => b.status !== "cancelled" && !b.linked_team_id)
            .sort((a, b) => new Date(a.start_time) - new Date(b.start_time)),
        ),
      );

  useEffect(() => {
    load();
    loadBookings();
    api.get("/pricing").then((r) => setPricingRules(r.data));
  }, []);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const activeTeams = useMemo(
    () => teams.filter((t) => t.status === "active"),
    [teams],
  );
  const completedTeams = useMemo(
    () => teams.filter((t) => t.status === "completed"),
    [teams],
  );

  return (
    <div className="space-y-6" data-testid="team-sessions-panel">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <p className="text-sm text-[#94A3B8]">
          Run a tab for a walk-in team across multiple games, then bill
          everything at once.
        </p>
        <Button
          onClick={() => setNewTeamOpen(true)}
          data-testid="new-team-btn"
          className="bg-[#EAB308] hover:bg-[#FDE047] text-[#0A0A0E] w-full sm:w-auto"
        >
          <Plus className="w-4 h-4 mr-2" /> New Team
        </Button>
      </div>

      {activeTeams.length === 0 ? (
        <div className="bg-[#14141A] border border-[#1F1F2E] rounded-lg p-12 text-center text-[#94A3B8]">
          No active teams. Create one to start tracking game sessions.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {activeTeams.map((team) => (
            <TeamCard
              key={team.id}
              team={team}
              pricingRules={pricingRules}
              now={now}
              onChange={load}
              onTeamEnded={onTeamEnded}
            />
          ))}
        </div>
      )}

      {completedTeams.length > 0 && (
        <div>
          <div className="text-xs uppercase tracking-widest text-[#94A3B8] mb-2 mt-6">
            Completed Teams
          </div>
          <div className="bg-[#14141A] border border-[#1F1F2E] rounded-lg overflow-hidden">
            {completedTeams.map((team) => (
              <CompletedTeamRow
                key={team.id}
                team={team}
                pricingRules={pricingRules}
              />
            ))}
          </div>
        </div>
      )}

      <NewTeamDialog
        open={newTeamOpen}
        onOpenChange={setNewTeamOpen}
        bookings={bookings}
        onCreated={() => {
          load();
          loadBookings();
        }}
      />
    </div>
  );
}

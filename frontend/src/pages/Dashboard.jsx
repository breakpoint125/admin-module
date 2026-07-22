import React, { useEffect, useState } from "react";
import api from "@/lib/api";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  LineChart,
  Line,
} from "recharts";
import { Wallet, TrendingUp, TrendingDown, CalendarClock, Wrench, BellRing } from "lucide-react";
import { fmtINR } from "@/lib/constants";
import { Skeleton } from "@/components/ui/skeleton";

function Kpi({ label, value, icon: Icon, accent = "text-white", sub, testid }) {
  return (
    <div
      data-testid={testid}
      className="bg-[#14141A] border border-[#1F1F2E] rounded-lg p-6 transition-all hover:-translate-y-0.5 hover:border-white/20"
    >
      <div className="flex items-center justify-between mb-4">
        <div className="text-[11px] uppercase tracking-widest text-[#94A3B8]">{label}</div>
        <Icon className="w-4 h-4 text-[#94A3B8]" />
      </div>
      <div className={`font-heading text-3xl font-bold tracking-tight ${accent}`}>{value}</div>
      {sub && <div className="text-xs text-[#94A3B8] mt-2">{sub}</div>}
    </div>
  );
}

export default function Dashboard() {
  const [data, setData] = useState(null);

  useEffect(() => {
    api.get("/analytics/summary").then((r) => setData(r.data));
  }, []);

  if (!data) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-64 bg-[#14141A]" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => <Skeleton key={i} className="h-32 bg-[#14141A]" />)}
        </div>
      </div>
    );
  }

  const { kpis, monthly, popular, income_by_activity: incomeByActivity = [] } = data;

  return (
    <div className="space-y-8" data-testid="dashboard-page">
      <div className="flex items-end justify-between">
        <div>
          <div className="text-xs uppercase tracking-widest text-[#EAB308] mb-2">Command Center</div>
          <h1 className="font-heading text-4xl font-bold tracking-tight">Dashboard</h1>
          <p className="text-sm text-[#94A3B8] mt-1">Live overview of Break Point — {new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}</p>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-3 gap-6">
        <Kpi
          testid="kpi-income-month"
          label="Income (This Month)"
          value={fmtINR(kpis.income_month)}
          icon={TrendingUp}
          accent="text-[#10B981]"
          sub={`Total lifetime: ${fmtINR(kpis.income_total)}`}
        />
        <Kpi
          testid="kpi-expense-month"
          label="Expenses (This Month)"
          value={fmtINR(kpis.expense_month)}
          icon={TrendingDown}
          accent="text-[#EF4444]"
          sub={`Total lifetime: ${fmtINR(kpis.expense_total)}`}
        />
        <Kpi
          testid="kpi-profit-month"
          label="Net Profit (This Month)"
          value={fmtINR(kpis.profit_month)}
          icon={Wallet}
          accent={kpis.profit_month >= 0 ? "text-[#EAB308]" : "text-[#EF4444]"}
          sub={`Total lifetime: ${fmtINR(kpis.profit_total)}`}
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Kpi testid="kpi-bookings" label="Bookings This Month" value={kpis.bookings_month} icon={CalendarClock} />
        <Kpi testid="kpi-maintenance" label="Pending Maintenance" value={kpis.pending_maintenance} icon={Wrench} accent={kpis.pending_maintenance ? "text-[#EAB308]" : "text-white"} />
        <Kpi testid="kpi-reminders" label="Upcoming Reminders (7d)" value={kpis.upcoming_reminders} icon={BellRing} />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-[#14141A] border border-[#1F1F2E] rounded-lg p-6">
          <div className="mb-4">
            <h3 className="font-heading text-xl font-semibold tracking-tight">Income vs Expenses</h3>
            <p className="text-xs text-[#94A3B8]">Trailing 6 months</p>
          </div>
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={monthly}>
              <CartesianGrid stroke="#ffffff" strokeOpacity={0.06} />
              <XAxis dataKey="month" stroke="#94A3B8" fontSize={11} />
              <YAxis stroke="#94A3B8" fontSize={11} tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}k`} />
              <Tooltip contentStyle={{ background: "#0A0A0E", border: "1px solid #1F1F2E", borderRadius: 6 }} formatter={(v) => fmtINR(v)} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Line type="monotone" dataKey="income" stroke="#10B981" strokeWidth={2} dot={{ r: 3 }} />
              <Line type="monotone" dataKey="expense" stroke="#EF4444" strokeWidth={2} dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>

        <div className="bg-[#14141A] border border-[#1F1F2E] rounded-lg p-6">
          <div className="mb-4">
            <h3 className="font-heading text-xl font-semibold tracking-tight">Popular Activities</h3>
            <p className="text-xs text-[#94A3B8]">By total bookings</p>
          </div>
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={popular} layout="vertical" margin={{ left: 20 }}>
              <CartesianGrid stroke="#ffffff" strokeOpacity={0.06} />
              <XAxis type="number" stroke="#94A3B8" fontSize={11} />
              <YAxis dataKey="label" type="category" stroke="#94A3B8" fontSize={10} width={100} />
              <Tooltip contentStyle={{ background: "#0A0A0E", border: "1px solid #1F1F2E", borderRadius: 6 }} />
              <Bar dataKey="count" fill="#EAB308" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="bg-[#14141A] border border-[#1F1F2E] rounded-lg p-6">
        <h3 className="font-heading text-xl font-semibold tracking-tight mb-1">Revenue by Activity</h3>
        <p className="text-xs text-[#94A3B8] mb-4">Booking-based projection vs. logged income</p>
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-4">
          {popular.map((p) => {
            const logged = incomeByActivity.find((i) => i.activity === p.activity)?.income || 0;
            return (
              <div key={p.activity} className="border border-[#1F1F2E] rounded-md p-4 hover:border-[#EAB308]/50 transition-colors">
                <div className="text-[10px] uppercase tracking-widest text-[#94A3B8] truncate">{p.label}</div>
                <div className="font-heading text-xl font-bold mt-2">{fmtINR(logged || p.revenue)}</div>
                <div className="text-xs text-[#94A3B8] mt-1">{p.count} bookings</div>
                {logged > 0 && (
                  <div className="text-[10px] text-[#10B981] mt-1">₹ logged: {fmtINR(logged)}</div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

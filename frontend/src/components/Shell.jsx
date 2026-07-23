import React, { useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  CalendarClock,
  Wallet,
  Users,
  Megaphone,
  Wrench,
  BellRing,
  FileSpreadsheet,
  LogOut,
  Zap,
  Menu,
  X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/sonner";

const nav = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, id: "dashboard" },
  { to: "/bookings", label: "Bookings", icon: CalendarClock, id: "bookings" },
  { to: "/finances", label: "Income & Expenses", icon: Wallet, id: "finances" },
  { to: "/customers", label: "Customers", icon: Users, id: "customers" },
  { to: "/community", label: "Community", icon: Megaphone, id: "community" },
  { to: "/maintenance", label: "Maintenance", icon: Wrench, id: "maintenance" },
  { to: "/reminders", label: "Reminders", icon: BellRing, id: "reminders" },
  { to: "/reports", label: "Reports", icon: FileSpreadsheet, id: "reports" },
];

export default function Shell({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  return (
    <div className="min-h-screen flex bg-[#0A0A0E] text-[#F8FAFC]">
      {/* Mobile top bar */}
      <div className="md:hidden fixed top-0 inset-x-0 z-40 flex items-center justify-between px-4 h-14 border-b border-[#1F1F2E] bg-[#0A0A0E]">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-md bg-[#EAB308] flex items-center justify-center">
            <Zap className="w-4 h-4 text-[#0A0A0E]" strokeWidth={2.5} />
          </div>
          <div className="font-heading text-base font-bold tracking-tight">Break Point</div>
        </div>
        <button
          onClick={() => setMobileOpen(true)}
          data-testid="mobile-menu-open"
          className="text-[#94A3B8] hover:text-white p-2"
          aria-label="Open menu"
        >
          <Menu className="w-5 h-5" />
        </button>
      </div>

      {/* Mobile overlay backdrop */}
      {mobileOpen && (
        <div
          className="md:hidden fixed inset-0 z-40 bg-black/70"
          onClick={() => setMobileOpen(false)}
          data-testid="mobile-menu-overlay"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`w-64 shrink-0 border-r border-[#1F1F2E] bg-[#0A0A0E] flex flex-col h-screen fixed z-50 transition-transform duration-200
          ${mobileOpen ? "translate-x-0" : "-translate-x-full"} md:translate-x-0`}
      >
        <div className="px-6 py-6 flex items-center justify-between gap-3 border-b border-[#1F1F2E]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-md bg-[#EAB308] flex items-center justify-center">
              <Zap className="w-5 h-5 text-[#0A0A0E]" strokeWidth={2.5} />
            </div>
            <div>
              <div className="font-heading text-lg font-bold tracking-tight leading-none">
                Break Point
              </div>
              <div className="text-[10px] uppercase tracking-widest text-[#94A3B8] mt-1">
                Command Center
              </div>
            </div>
          </div>
          <button
            onClick={() => setMobileOpen(false)}
            data-testid="mobile-menu-close"
            className="md:hidden text-[#94A3B8] hover:text-white p-1"
            aria-label="Close menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-6 space-y-1 overflow-y-auto">
          {nav.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.to === "/"}
              onClick={() => setMobileOpen(false)}
              data-testid={`sidebar-nav-${n.id}`}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-md text-sm transition-all border-l-2 ${
                  isActive
                    ? "bg-[#14141A] border-[#EAB308] text-white"
                    : "border-transparent text-[#94A3B8] hover:text-white hover:bg-[#14141A]/60"
                }`
              }
            >
              <n.icon className="w-4 h-4" />
              <span>{n.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="p-4 border-t border-[#1F1F2E]">
          <div className="text-xs text-[#94A3B8] mb-1">Signed in as</div>
          <div className="text-sm truncate mb-3">{user?.email}</div>
          <Button
            variant="outline"
            className="w-full border-[#1F1F2E] bg-transparent text-[#F8FAFC] hover:bg-[#14141A] hover:text-white"
            onClick={handleLogout}
            data-testid="logout-btn"
          >
            <LogOut className="w-4 h-4 mr-2" /> Log out
          </Button>
        </div>
      </aside>

      <main className="flex-1 min-w-0 overflow-x-hidden pt-14 md:pt-0">
        <div className="max-w-[1600px] mx-auto p-4 sm:p-6 md:p-8 md:pl-72">{children}</div>
      </main>
      <Toaster theme="dark" position="top-right" richColors />
    </div>
  );
}

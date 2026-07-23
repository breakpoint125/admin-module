import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Zap, Loader2 } from "lucide-react";
import { toast } from "sonner";

const BG =
  "https://images.pexels.com/photos/36899797/pexels-photo-36899797.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940";

export default function Login() {
  const [email, setEmail] = useState("owner@breakpoint.com");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await login(email, password);
      navigate("/");
    } catch (err) {
      const detail = err?.response?.data?.detail || "Login failed";
      toast.error(typeof detail === "string" ? detail : "Login failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex bg-[#0A0A0E] text-white">
      {/* Left: image */}
      <div className="hidden md:block md:w-1/2 relative">
        <img
          src={BG}
          alt="Gaming lounge"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-black/70 via-black/50 to-transparent" />
        <div className="relative z-10 h-full flex flex-col justify-between p-12">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-md bg-[#EAB308] flex items-center justify-center">
              <Zap className="w-6 h-6 text-[#0A0A0E]" strokeWidth={2.5} />
            </div>
            <div>
              <div className="font-heading text-2xl font-bold tracking-tight">
                Break Point
              </div>
              <div className="text-[11px] uppercase tracking-widest text-[#94A3B8]">
                Command Center
              </div>
            </div>
          </div>
          <div className="space-y-3">
            <div className="inline-block px-3 py-1 rounded-full bg-[#EAB308]/20 border border-[#EAB308]/40 text-[11px] uppercase tracking-widest text-[#EAB308]">
              Owner Access Only
            </div>
            <h1 className="font-heading text-5xl font-bold tracking-tight leading-tight">
              Run your gaming
              <br />
              center like a pro.
            </h1>
            <p className="text-[#94A3B8] max-w-md">
              Track bookings, monitor income, schedule maintenance and export
              reports — all from one obsidian command deck.
            </p>
          </div>
        </div>
      </div>

      {/* Right: form */}
      <div className="w-full md:w-1/2 flex items-center justify-center p-8">
        <form
          onSubmit={submit}
          className="w-full max-w-md space-y-6"
          data-testid="login-form"
        >
          <div className="space-y-2">
            <div className="text-xs uppercase tracking-widest text-[#EAB308]">
              Sign in
            </div>
            <h2 className="font-heading text-3xl font-bold tracking-tight">
              Welcome back, Owner
            </h2>
            <p className="text-sm text-[#94A3B8]">
              Enter your credentials to access the command center.
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="email" className="text-[#94A3B8]">
              Email
            </Label>
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              data-testid="login-email-input"
              required
              className="bg-[#0A0A0E] border-[#1F1F2E] focus-visible:ring-[#EAB308] h-11"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="password" className="text-[#94A3B8]">
              Password
            </Label>
            <Input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              data-testid="login-password-input"
              required
              className="bg-[#0A0A0E] border-[#1F1F2E] focus-visible:ring-[#EAB308] h-11"
            />
          </div>

          <Button
            type="submit"
            disabled={loading}
            data-testid="login-submit-btn"
            className="w-full h-11 bg-[#EAB308] hover:bg-[#FDE047] text-[#0A0A0E] font-medium"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Sign in"}
          </Button>
        </form>
      </div>
    </div>
  );
}

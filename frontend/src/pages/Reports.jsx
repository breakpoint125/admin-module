import React, { useState } from "react";
import { API } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Download, FileSpreadsheet } from "lucide-react";
import { toast } from "sonner";

export default function Reports() {
  const [kind, setKind] = useState("all");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [loading, setLoading] = useState(false);

  const download = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem("bp_token");
      const params = new URLSearchParams({ kind });
      if (start && end) {
        params.append("start", new Date(start).toISOString());
        params.append("end", new Date(end + "T23:59:59").toISOString());
      }
      const resp = await fetch(`${API}/reports/export?${params.toString()}`, {
        credentials: "include",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!resp.ok) throw new Error("Failed");
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `breakpoint_${kind}_${Date.now()}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success("Report downloaded");
    } catch (err) {
      toast.error("Failed to export");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6" data-testid="reports-page">
      <div>
        <div className="text-xs uppercase tracking-widest text-[#EAB308] mb-2">Exports</div>
        <h1 className="font-heading text-4xl font-bold tracking-tight">Reports</h1>
        <p className="text-sm text-[#94A3B8] mt-1">Download your data as an Excel workbook.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-[#14141A] border border-[#1F1F2E] rounded-lg p-8">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-10 h-10 rounded-md bg-[#EAB308]/15 border border-[#EAB308]/30 flex items-center justify-center">
              <FileSpreadsheet className="w-5 h-5 text-[#EAB308]" />
            </div>
            <div>
              <h3 className="font-heading text-xl font-semibold tracking-tight">Excel Export</h3>
              <p className="text-xs text-[#94A3B8]">Choose the data set and optionally filter by date range.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <Label className="text-[#94A3B8]">Data</Label>
              <Select value={kind} onValueChange={setKind}>
                <SelectTrigger data-testid="report-kind" className="bg-[#0A0A0E] border-[#1F1F2E]"><SelectValue /></SelectTrigger>
                <SelectContent className="bg-[#14141A] border-[#1F1F2E] text-white">
                  <SelectItem value="all">All (multi-sheet)</SelectItem>
                  <SelectItem value="transactions">Transactions</SelectItem>
                  <SelectItem value="bookings">Bookings</SelectItem>
                  <SelectItem value="maintenance">Maintenance</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-[#94A3B8]">From</Label>
              <Input type="date" value={start} onChange={(e) => setStart(e.target.value)}
                data-testid="report-start" className="bg-[#0A0A0E] border-[#1F1F2E]" />
            </div>
            <div>
              <Label className="text-[#94A3B8]">To</Label>
              <Input type="date" value={end} onChange={(e) => setEnd(e.target.value)}
                data-testid="report-end" className="bg-[#0A0A0E] border-[#1F1F2E]" />
            </div>
          </div>

          <Button onClick={download} disabled={loading} data-testid="download-report-btn"
            className="mt-6 bg-[#EAB308] hover:bg-[#FDE047] text-[#0A0A0E]">
            <Download className="w-4 h-4 mr-2" /> {loading ? "Generating…" : "Download .xlsx"}
          </Button>
        </div>

        <div className="bg-[#14141A] border border-[#1F1F2E] rounded-lg p-6">
          <h3 className="font-heading text-lg font-semibold tracking-tight mb-3">What&apos;s included</h3>
          <ul className="text-sm text-[#94A3B8] space-y-2">
            <li>• <span className="text-white">Transactions</span> — date, type, category, amount, description</li>
            <li>• <span className="text-white">Bookings</span> — activity, unit, customer, phone, duration, price</li>
            <li>• <span className="text-white">Maintenance</span> — equipment, task, cost, status</li>
          </ul>
          <div className="mt-4 pt-4 border-t border-[#1F1F2E] text-xs text-[#94A3B8]">
            Leave date fields empty to export all historical data.
          </div>
        </div>
      </div>
    </div>
  );
}

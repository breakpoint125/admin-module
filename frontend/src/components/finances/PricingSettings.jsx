import React, { useEffect, useState } from "react";
import api from "@/lib/api";
import { fmtINR } from "@/lib/constants";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle,
  AlertDialogDescription, AlertDialogFooter, AlertDialogAction, AlertDialogCancel,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";

const tierLabel = (tier, unitSuffix) => {
  if (tier.min_qty === tier.max_qty) return `${tier.min_qty} ${unitSuffix}`;
  if (tier.max_qty == null) return `${tier.min_qty}+ ${unitSuffix}s`;
  return `${tier.min_qty}-${tier.max_qty} ${unitSuffix}s`;
};

function PricingCard({ rule, onSaved }) {
  const [form, setForm] = useState(rule);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => setForm(rule), [rule]);

  const dirty = JSON.stringify(form) !== JSON.stringify(rule);

  const diffLines = () => {
    if (rule.rate_type === "flat") {
      return form.flat_price !== rule.flat_price
        ? [`Price/hour: ${fmtINR(rule.flat_price)} → ${fmtINR(form.flat_price)}`]
        : [];
    }
    if (rule.rate_type === "tiered_qty") {
      const unit = rule.billing_unit_minutes === 60 ? "Controller" : rule.key === "rc_construction" ? "Vehicle" : "Car";
      return form.tiers
        .map((t, i) => ({ before: rule.tiers[i], after: t }))
        .filter(({ before, after }) => before.price !== after.price)
        .map(({ before, after }) => `${tierLabel(before, unit)}: ${fmtINR(before.price)} → ${fmtINR(after.price)}`);
    }
    return form.models
      .map((m, i) => ({ before: rule.models[i], after: m }))
      .filter(({ before, after }) => before.price !== after.price)
      .map(({ before, after }) => `${before.label}: ${fmtINR(before.price)} → ${fmtINR(after.price)}`);
  };

  const save = async () => {
    setSaving(true);
    try {
      const payload =
        rule.rate_type === "flat" ? { flat_price: Number(form.flat_price) }
        : rule.rate_type === "tiered_qty" ? { tiers: form.tiers.map((t) => ({ ...t, price: Number(t.price) })) }
        : { models: form.models.map((m) => ({ ...m, price: Number(m.price) })) };
      await api.put(`/pricing/${rule.key}`, payload);
      toast.success(`${rule.label} pricing updated`);
      setConfirmOpen(false);
      onSaved();
    } catch (err) {
      toast.error("Failed to update pricing");
    } finally {
      setSaving(false);
    }
  };

  const intervalNote = rule.billing_unit_minutes === 60 ? "per hour" : "per 15 min";

  return (
    <div className="bg-[#14141A] border border-[#1F1F2E] rounded-lg p-4 sm:p-6 space-y-4" data-testid={`pricing-card-${rule.key}`}>
      <div className="flex items-center justify-between">
        <div>
          <div className="font-heading text-lg font-bold tracking-tight">{rule.label}</div>
          <div className="text-xs text-[#94A3B8]">{intervalNote}</div>
        </div>
        <Button
          disabled={!dirty}
          onClick={() => setConfirmOpen(true)}
          data-testid={`pricing-save-${rule.key}`}
          className="bg-[#EAB308] hover:bg-[#FDE047] text-[#0A0A0E] disabled:opacity-30"
        >
          Save
        </Button>
      </div>

      {rule.rate_type === "flat" && (
        <div className="max-w-xs">
          <Label className="text-[#94A3B8]">Price (₹/hour)</Label>
          <Input type="number" min="0" value={form.flat_price}
            onChange={(e) => setForm({ ...form, flat_price: e.target.value })}
            className="bg-[#0A0A0E] border-[#1F1F2E]" />
        </div>
      )}

      {rule.rate_type === "tiered_qty" && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
          {form.tiers.map((tier, i) => (
            <div key={i}>
              <Label className="text-[#94A3B8]">
                {tierLabel(tier, rule.billing_unit_minutes === 60 ? "Controller" : rule.key === "rc_construction" ? "Vehicle" : "Car")}
              </Label>
              <Input type="number" min="0" value={tier.price}
                onChange={(e) => {
                  const tiers = [...form.tiers];
                  tiers[i] = { ...tiers[i], price: e.target.value };
                  setForm({ ...form, tiers });
                }}
                className="bg-[#0A0A0E] border-[#1F1F2E]" />
            </div>
          ))}
        </div>
      )}

      {rule.rate_type === "per_model" && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
          {form.models.map((model, i) => (
            <div key={model.key}>
              <Label className="text-[#94A3B8]">{model.label}</Label>
              <Input type="number" min="0" value={model.price}
                onChange={(e) => {
                  const models = [...form.models];
                  models[i] = { ...models[i], price: e.target.value };
                  setForm({ ...form, models });
                }}
                className="bg-[#0A0A0E] border-[#1F1F2E]" />
            </div>
          ))}
        </div>
      )}

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent className="bg-[#14141A] border-[#1F1F2E] text-white">
          <AlertDialogHeader>
            <AlertDialogTitle>Confirm price change</AlertDialogTitle>
            <AlertDialogDescription className="text-[#94A3B8]">
              <div className="space-y-1 mt-2">
                {diffLines().map((line, i) => <div key={i}>{line}</div>)}
              </div>
              <div className="mt-3">
                All future Team Sessions will bill at the new price. Already-completed sessions keep their original price.
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-[#1F1F2E] bg-transparent text-white hover:bg-[#0A0A0E]">Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={saving}
              onClick={(e) => { e.preventDefault(); save(); }}
              data-testid={`pricing-confirm-${rule.key}`}
              className="bg-[#EAB308] hover:bg-[#FDE047] text-[#0A0A0E]"
            >
              Confirm
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export default function PricingSettings() {
  const [rules, setRules] = useState([]);

  const load = () => api.get("/pricing").then((r) => setRules(r.data));
  useEffect(() => { load(); }, []);

  return (
    <div className="space-y-6" data-testid="pricing-settings-panel">
      <p className="text-sm text-[#94A3B8]">
        Prices here drive Team Session billing. Changing a price only affects sessions started afterward.
      </p>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {rules.map((rule) => (
          <PricingCard key={rule.key} rule={rule} onSaved={load} />
        ))}
      </div>
    </div>
  );
}

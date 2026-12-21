"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight, Plus, ShieldAlert, ShieldCheck, Trash2 } from "lucide-react";
import type { EstimateDTO } from "@/types/invotize";
import { DP_PRESETS, type DpPresetKey, addDays, formatIDR } from "@/lib/finance";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { GradeBadge, toInputDate } from "@/components/ui/Badges";

interface StageRow {
  label: string;
  percentage: number;
  dueDate: string;
}

export function ConvertToInvoiceModal({
  estimate,
  onClose,
  onConverted,
}: {
  estimate: EstimateDTO | null;
  onClose: () => void;
  onConverted: (invoiceId: string, invoiceNumber: string) => void;
}) {
  const [scheme, setScheme] = useState<"FULL" | "INSTALLMENT">("INSTALLMENT");
  const [activePreset, setActivePreset] = useState<DpPresetKey>("dp30");
  const [stages, setStages] = useState<StageRow[]>([]);
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const applyPreset = (key: DpPresetKey) => {
    const preset = DP_PRESETS[key];
    setActivePreset(key);
    setScheme(preset.scheme);
    const today = new Date();
    setStages(
      preset.stages.map((s) => ({
        label: s.label,
        percentage: s.percentage,
        dueDate: toInputDate(addDays(today, s.offsetDays)),
      }))
    );
  };

  useEffect(() => {
    if (!estimate) return;
    setError(null);
    setNotes(estimate.notes || "");
    // Smart DP Recommendation Bridge: pre-select the client's Grade-based DP preset
    applyPreset(estimate.client.metrics.recommendedPreset);
  }, [estimate]);

  const pctTotal = stages.reduce((s, st) => s + (Math.round(Number(st.percentage)) || 0), 0);

  const previewAmounts = (() => {
    if (!estimate || !stages.length) return [];
    let allocated = 0;
    return stages.map((st, idx) => {
      const pct = Math.round(Number(st.percentage)) || 0;
      const isLast = idx === stages.length - 1;
      const amount = isLast
        ? Math.max(0, Math.round(estimate.total) - allocated)
        : Math.round(estimate.total * (pct / 100));
      allocated += amount;
      return amount;
    });
  })();

  const handleStageChange = (idx: number, field: keyof StageRow, value: string | number) => {
    setStages((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, [field]: value } : row))
    );
  };

  const addCustomStage = () => {
    if (stages.length >= 4) return;
    setScheme("INSTALLMENT");
    setStages((prev) => [
      ...prev,
      {
        label: `Milestone ${prev.length + 1}`,
        percentage: Math.max(10, 100 - pctTotal),
        dueDate: toInputDate(addDays(new Date(), 30)),
      },
    ]);
  };

  const removeStage = (idx: number) => {
    if (stages.length <= 2) return;
    setStages((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!estimate) return;
    if (scheme === "INSTALLMENT" && pctTotal !== 100) {
      setError(`Installment percentages must total 100% (currently ${pctTotal}%).`);
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch(`/api/estimates/${estimate.id}/convert`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paymentScheme: scheme,
          milestones: stages.map((s) => ({
            label: s.label,
            percentage: Math.round(Number(s.percentage)),
            dueDate: s.dueDate,
          })),
          notes,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to convert estimate.");
        return;
      }
      onConverted(json.invoice.id, json.invoice.invoiceNumber);
    } catch {
      setError("Network error while converting estimate.");
    } finally {
      setSubmitting(false);
    }
  };

  const metrics = estimate?.client.metrics;
  const isSlowRisk = metrics && (metrics.grade === "C" || metrics.grade === "D");

  return (
    <ModalDialog
      open={Boolean(estimate)}
      onClose={onClose}
      title={estimate ? `Convert ${estimate.estimateNumber} to Invoice` : "Convert Estimate"}
      subtitle={
        estimate
          ? `${estimate.client.name} · ${estimate.title} · ${formatIDR(estimate.total)}`
          : undefined
      }
    >
      {estimate && metrics ? (
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Smart DP Recommendation Banner powered by Client Payment Speed Score */}
          <div
            className={`rounded-2xl p-4 text-white ${
              isSlowRisk ? "inv-obsidian" : "inv-mist-hero"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-medium tracking-wide uppercase opacity-90">
                {isSlowRisk ? (
                  <ShieldAlert className="h-4 w-4 text-[#e7a69b]" />
                ) : (
                  <ShieldCheck className="h-4 w-4 text-white" />
                )}
                Smart DP Recommendation
              </div>
              <GradeBadge grade={metrics.grade} avgPayDays={metrics.avgPayDays} />
            </div>
            <div className="mt-2 text-sm font-medium">{metrics.recommendationTitle}</div>
            <p className="mt-0.5 text-xs text-white/80">{metrics.recommendationReason}</p>
          </div>

          {/* Preset Scheme Selector */}
          <div>
            <div className="mb-2 text-xs font-medium text-[#5c6068]">
              Payment Terms & Down Payment Scheme
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {(Object.keys(DP_PRESETS) as DpPresetKey[]).map((key) => {
                const preset = DP_PRESETS[key];
                const isSelected = activePreset === key && scheme === preset.scheme;
                const isRecommended = metrics.recommendedPreset === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => applyPreset(key)}
                    className={`relative rounded-2xl border px-3 py-3 text-left transition ${
                      isSelected
                        ? "border-[#111214] bg-[#111214] text-white"
                        : "border-black/[0.08] bg-[#f8f9fb] text-[#111214] hover:border-black/25"
                    }`}
                  >
                    <div className="text-xs font-medium">{preset.shortLabel}</div>
                    <div
                      className={`mt-0.5 text-[10px] ${
                        isSelected ? "text-white/70" : "text-[#8b909a]"
                      }`}
                    >
                      {preset.scheme === "FULL"
                        ? "Single invoice"
                        : `${preset.stages.length} milestones`}
                    </div>
                    {isRecommended ? (
                      <span
                        className={`mt-1.5 inline-block rounded-full px-2 py-0.5 text-[9px] font-medium ${
                          isSelected
                            ? "bg-white/20 text-white"
                            : "bg-[#111214] text-white"
                        }`}
                      >
                        Recommended
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Milestone Schedule Editor */}
          <div className="rounded-2xl border border-black/[0.07] bg-[#f8f9fb] p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-medium text-[#111214]">
                Milestone Breakdown (exact IDR rounding)
              </span>
              <span
                className={`text-xs font-medium tabular-nums ${
                  pctTotal === 100 ? "text-[#2f573d]" : "text-[#8d3528]"
                }`}
              >
                Total: {pctTotal}% · {formatIDR(estimate.total)}
              </span>
            </div>

            <div className="space-y-2.5">
              {stages.map((st, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-12 items-center gap-2 rounded-xl border border-black/[0.06] bg-white p-2.5"
                >
                  <input
                    type="text"
                    required
                    value={st.label}
                    onChange={(e) => handleStageChange(idx, "label", e.target.value)}
                    aria-label={`Milestone ${idx + 1} label`}
                    className="col-span-12 rounded-lg border border-black/[0.08] px-2.5 py-1.5 text-xs text-[#111214] outline-none focus:border-[#111214] sm:col-span-4"
                  />
                  <div className="col-span-4 flex items-center gap-1 sm:col-span-2">
                    <input
                      type="number"
                      min={1}
                      max={100}
                      disabled={scheme === "FULL"}
                      value={st.percentage}
                      onChange={(e) =>
                        handleStageChange(idx, "percentage", Number(e.target.value))
                      }
                      aria-label={`Milestone ${idx + 1} percentage`}
                      className="w-full rounded-lg border border-black/[0.08] px-2 py-1.5 text-xs tabular-nums text-[#111214] outline-none focus:border-[#111214] disabled:bg-[#f5f6f8]"
                    />
                    <span className="text-xs text-[#8b909a]">%</span>
                  </div>
                  <input
                    type="date"
                    required
                    value={st.dueDate}
                    onChange={(e) => handleStageChange(idx, "dueDate", e.target.value)}
                    aria-label={`Milestone ${idx + 1} due date`}
                    className="col-span-6 rounded-lg border border-black/[0.08] px-2 py-1.5 text-xs text-[#111214] outline-none focus:border-[#111214] sm:col-span-3"
                  />
                  <div className="col-span-10 text-right text-xs font-medium text-[#111214] tabular-nums sm:col-span-2">
                    {formatIDR(previewAmounts[idx] ?? 0)}
                  </div>
                  <div className="col-span-2 flex justify-end sm:col-span-1">
                    {scheme === "INSTALLMENT" && stages.length > 2 ? (
                      <button
                        type="button"
                        onClick={() => removeStage(idx)}
                        aria-label="Remove milestone"
                        className="rounded-lg p-1 text-[#8b909a] hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>

            {scheme === "INSTALLMENT" && stages.length < 4 ? (
              <button
                type="button"
                onClick={addCustomStage}
                className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-[#111214] hover:underline"
              >
                <Plus className="h-3.5 w-3.5" />
                Add milestone stage (max 4)
              </button>
            ) : null}
          </div>

          <div>
            <label
              htmlFor="convert-notes"
              className="mb-1.5 block text-xs font-medium text-[#5c6068]"
            >
              Invoice notes
            </label>
            <textarea
              id="convert-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-2xl border border-black/[0.08] bg-[#f8f9fb] px-3.5 py-2.5 text-xs text-[#111214] outline-none focus:border-[#111214] focus:bg-white"
            />
          </div>

          {error ? (
            <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2 text-xs text-red-700">
              {error}
            </p>
          ) : null}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-black/[0.08] px-5 py-2.5 text-xs font-medium text-[#5c6068] hover:text-[#111214]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || (scheme === "INSTALLMENT" && pctTotal !== 100)}
              className="inline-flex items-center gap-2 rounded-full bg-[#111214] px-6 py-2.5 text-xs font-medium text-white transition hover:bg-[#23252a] disabled:opacity-50"
            >
              {submitting ? "Creating Invoice..." : "Create Invoice & Milestones"}
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </form>
      ) : null}
    </ModalDialog>
  );
}

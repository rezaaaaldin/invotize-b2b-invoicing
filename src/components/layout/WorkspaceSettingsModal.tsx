"use client";

import { useEffect, useState } from "react";
import { ModalDialog } from "@/components/ui/ModalDialog";
import type { UserProfile } from "@/types/invotize";

export function WorkspaceSettingsModal({
  open,
  onClose,
  user,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  user: UserProfile;
  onSaved: (updated: UserProfile) => void;
}) {
  const [name, setName] = useState(user.name);
  const [companyName, setCompanyName] = useState(user.companyName);
  const [bankName, setBankName] = useState(user.bankName);
  const [bankAccount, setBankAccount] = useState(user.bankAccount);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(user.name);
    setCompanyName(user.companyName);
    setBankName(user.bankName);
    setBankAccount(user.bankAccount);
    setError(null);
  }, [open, user]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const res = await fetch("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, companyName, bankName, bankAccount }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Could not update workspace settings.");
        return;
      }
      onSaved(json.user as UserProfile);
      onClose();
    } catch {
      setError("Network error while saving settings.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Workspace Settings"
      subtitle="Company identity & bank settlement details displayed on printable invoices and payment reminders."
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="ws-name"
            className="mb-1.5 block text-xs font-medium text-[#5c6068]"
          >
            Your full name
          </label>
          <input
            id="ws-name"
            type="text"
            autoComplete="name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-2xl border border-black/[0.1] bg-[#f8f9fb] px-4 py-2.5 text-sm text-[#111214] outline-none focus:border-[#111214] focus:bg-white"
          />
        </div>

        <div>
          <label
            htmlFor="ws-company"
            className="mb-1.5 block text-xs font-medium text-[#5c6068]"
          >
            Company / studio name
          </label>
          <input
            id="ws-company"
            type="text"
            autoComplete="organization"
            required
            value={companyName}
            onChange={(e) => setCompanyName(e.target.value)}
            className="w-full rounded-2xl border border-black/[0.1] bg-[#f8f9fb] px-4 py-2.5 text-sm text-[#111214] outline-none focus:border-[#111214] focus:bg-white"
          />
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label
              htmlFor="ws-bank-name"
              className="mb-1.5 block text-xs font-medium text-[#5c6068]"
            >
              Bank name
            </label>
            <input
              id="ws-bank-name"
              type="text"
              value={bankName}
              onChange={(e) => setBankName(e.target.value)}
              placeholder="Bank Central Asia (BCA)"
              className="w-full rounded-2xl border border-black/[0.1] bg-[#f8f9fb] px-4 py-2.5 text-sm text-[#111214] outline-none focus:border-[#111214] focus:bg-white"
            />
          </div>
          <div>
            <label
              htmlFor="ws-bank-account"
              className="mb-1.5 block text-xs font-medium text-[#5c6068]"
            >
              Account number & holder
            </label>
            <input
              id="ws-bank-account"
              type="text"
              value={bankAccount}
              onChange={(e) => setBankAccount(e.target.value)}
              placeholder="8290-4412-88 · PT Invotize Studio"
              className="w-full rounded-2xl border border-black/[0.1] bg-[#f8f9fb] px-4 py-2.5 text-sm text-[#111214] outline-none focus:border-[#111214] focus:bg-white"
            />
          </div>
        </div>

        {error ? (
          <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2 text-xs text-red-700">
            {error}
          </p>
        ) : null}

        <div className="flex justify-end gap-2.5 border-t border-black/[0.06] pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-black/[0.1] px-5 py-2 text-xs font-medium text-[#5c6068]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-full bg-[#111214] px-6 py-2 text-xs font-medium text-white transition hover:bg-[#23252a] disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save Settings"}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}

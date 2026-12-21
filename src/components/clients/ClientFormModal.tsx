"use client";

import { useEffect, useId, useState } from "react";
import { ModalDialog } from "@/components/ui/ModalDialog";
import type { ClientWithMetrics } from "@/types/invotize";

interface ClientFormModalProps {
  open: boolean;
  onClose: () => void;
  client?: ClientWithMetrics | null;
  onSaved: (client: ClientWithMetrics) => void;
}

const INDUSTRY_SUGGESTIONS = [
  "Technology",
  "Fintech",
  "E-Commerce",
  "Creative & Media",
  "Logistics",
  "Healthcare",
  "Manufacturing",
  "Hospitality",
  "Consulting",
  "Retail & Consumer",
  "Property & Architecture",
];

export function ClientFormModal({
  open,
  onClose,
  client = null,
  onSaved,
}: ClientFormModalProps) {
  const isEdit = Boolean(client);
  const industryListId = useId();

  const [name, setName] = useState("");
  const [contactName, setContactName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [industry, setIndustry] = useState("Technology");
  const [address, setAddress] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (client) {
      setName(client.name);
      setContactName(client.contactName);
      setEmail(client.email);
      setPhone(client.phone);
      setIndustry(client.industry || "Technology");
      setAddress(client.address);
    } else {
      setName("");
      setContactName("");
      setEmail("");
      setPhone("");
      setIndustry("Technology");
      setAddress("");
    }
    setError(null);
  }, [open, client]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError("Company / client name is required.");
      return;
    }
    if (!contactName.trim()) {
      setError("Primary contact name is required.");
      return;
    }
    if (!email.trim()) {
      setError("Contact email is required.");
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = client ? `/api/clients/${client.id}` : "/api/clients";
      const method = client ? "PATCH" : "POST";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          contactName: contactName.trim(),
          email: email.trim(),
          phone: phone.trim(),
          industry: industry.trim() || "Technology",
          address: address.trim(),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "Failed to save client.");
        return;
      }

      onSaved(data.client as ClientWithMetrics);
      onClose();
    } catch {
      setError("Network error while saving client.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={isEdit ? "Edit Client" : "New Client"}
      subtitle={
        isEdit
          ? "Update billing contact details and company profile"
          : "Add a B2B client to track payment velocity and DP policies"
      }
      maxWidthClass="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label
              htmlFor="client-name"
              className="mb-1.5 block text-xs font-medium text-[#5c6068]"
            >
              Company / Client Name
            </label>
            <input
              id="client-name"
              type="text"
              required
              placeholder="e.g. PT Nusantara Digital"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-2xl border border-black/[0.1] bg-white px-3.5 py-2.5 text-sm text-[#111214] placeholder:text-[#9aa0ab] outline-none transition focus:border-[#111214]"
            />
          </div>

          <div>
            <label
              htmlFor="client-industry"
              className="mb-1.5 block text-xs font-medium text-[#5c6068]"
            >
              Industry
            </label>
            <input
              id="client-industry"
              type="text"
              list={industryListId}
              placeholder="e.g. Fintech"
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
              className="w-full rounded-2xl border border-black/[0.1] bg-white px-3.5 py-2.5 text-sm text-[#111214] placeholder:text-[#9aa0ab] outline-none transition focus:border-[#111214]"
            />
            <datalist id={industryListId}>
              {INDUSTRY_SUGGESTIONS.map((item) => (
                <option key={item} value={item} />
              ))}
            </datalist>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label
              htmlFor="client-contact"
              className="mb-1.5 block text-xs font-medium text-[#5c6068]"
            >
              Contact Person
            </label>
            <input
              id="client-contact"
              type="text"
              required
              placeholder="e.g. Raka Wijaya"
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              className="w-full rounded-2xl border border-black/[0.1] bg-white px-3.5 py-2.5 text-sm text-[#111214] placeholder:text-[#9aa0ab] outline-none transition focus:border-[#111214]"
            />
          </div>

          <div>
            <label
              htmlFor="client-phone"
              className="mb-1.5 block text-xs font-medium text-[#5c6068]"
            >
              Phone <span className="font-normal text-[#8b909a]">(optional)</span>
            </label>
            <input
              id="client-phone"
              type="tel"
              placeholder="+62 812-3456-7890"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full rounded-2xl border border-black/[0.1] bg-white px-3.5 py-2.5 text-sm text-[#111214] placeholder:text-[#9aa0ab] outline-none transition focus:border-[#111214]"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="client-email"
            className="mb-1.5 block text-xs font-medium text-[#5c6068]"
          >
            Billing Email
          </label>
          <input
            id="client-email"
            type="email"
            required
            placeholder="finance@company.co.id"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-2xl border border-black/[0.1] bg-white px-3.5 py-2.5 text-sm text-[#111214] placeholder:text-[#9aa0ab] outline-none transition focus:border-[#111214]"
          />
        </div>

        <div>
          <label
            htmlFor="client-address"
            className="mb-1.5 block text-xs font-medium text-[#5c6068]"
          >
            Office / Billing Address{" "}
            <span className="font-normal text-[#8b909a]">(optional)</span>
          </label>
          <textarea
            id="client-address"
            rows={2}
            placeholder="Jl. Jend. Sudirman Kav. 52-53, Jakarta Selatan"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className="w-full resize-none rounded-2xl border border-black/[0.1] bg-white px-3.5 py-2.5 text-sm text-[#111214] placeholder:text-[#9aa0ab] outline-none transition focus:border-[#111214]"
          />
        </div>

        {error ? (
          <div
            role="alert"
            className="rounded-2xl border border-[#eccac5] bg-[#faeeec] px-4 py-3 text-xs font-medium text-[#8d3528]"
          >
            {error}
          </div>
        ) : null}

        <div className="flex items-center justify-end gap-2.5 border-t border-black/[0.06] pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-black/[0.1] bg-white px-5 py-2.5 text-sm font-medium text-[#5c6068] transition hover:text-[#111214]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-full bg-[#111214] px-6 py-2.5 text-sm font-medium text-white transition hover:bg-[#23262b] disabled:opacity-50"
          >
            {submitting
              ? "Saving..."
              : isEdit
                ? "Save Changes"
                : "Create Client"}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}

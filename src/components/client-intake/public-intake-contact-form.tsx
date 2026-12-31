"use client";

import { useState, type FormEvent } from "react";
import { ArrowRight, Loader2, Lock, Mail, Phone, User } from "lucide-react";
import {
  validateClientIntakeContact,
  type ClientIntakeContact,
} from "@/lib/client-intake/contact";

export type SaveContactResult =
  | { ok: true }
  | {
      ok: false;
      error: string;
      fieldErrors?: Partial<Record<"name" | "email" | "phone", string>>;
    };

export function PublicIntakeContactForm({
  firmName,
  initialName,
  initialEmail,
  initialPhone,
  isEditing = false,
  hasPriorConversation = false,
  publicLinkNotice = false,
  saving = false,
  onSave,
  onCancel,
}: {
  firmName: string;
  initialName?: string | null;
  initialEmail?: string | null;
  initialPhone?: string | null;
  isEditing?: boolean;
  hasPriorConversation?: boolean;
  publicLinkNotice?: boolean;
  saving?: boolean;
  onSave: (contact: ClientIntakeContact) => Promise<SaveContactResult>;
  onCancel?: () => void;
}) {
  const [name, setName] = useState(initialName?.trim() ?? "");
  const [email, setEmail] = useState(initialEmail?.trim() ?? "");
  const [phone, setPhone] = useState(initialPhone?.trim() ?? "");
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<"name" | "email" | "phone", string>>
  >({});
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;

    const validated = validateClientIntakeContact({ name, email, phone });
    if (!validated.ok) {
      setFieldErrors(validated.fieldErrors);
      setFormError(null);
      return;
    }

    setFieldErrors({});
    setFormError(null);

    const result = await onSave(validated.contact);
    if (!result.ok) {
      if (result.fieldErrors) {
        setFieldErrors(result.fieldErrors);
      }
      setFormError(result.error);
    }
  };

  const heading = isEditing
    ? "Update your contact details"
    : hasPriorConversation
      ? "Add your contact details to continue"
      : `Before we begin, how can ${firmName} reach you?`;

  const description = isEditing
    ? `Keep your name, email, and phone current so ${firmName} can follow up on your submission.`
    : publicLinkNotice
      ? `Enter your details to begin. We'll email you a private intake link valid for 30 days so you can finish at your own pace. ${firmName} will only receive your intake once you complete and submit all details.`
      : `Your full name, email address, and phone number are required so ${firmName} knows who this intake belongs to and can follow up.`;

  return (
    <div className="mx-auto w-full max-w-lg py-2 sm:py-4">
      <div className="space-y-1.5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-brand-700">
          Step 1 · Contact details
        </p>
        <h2 className="font-heading text-lg font-semibold tracking-[-0.02em] text-navy-950 sm:text-xl">
          {heading}
        </h2>
        <p className="text-sm leading-relaxed text-ink-600">{description}</p>
        {publicLinkNotice && !isEditing && (
          <p className="rounded-xl border border-navy-950/10 bg-paper px-3.5 py-2.5 text-xs leading-relaxed text-ink-600">
            If you don&apos;t finish right away, we&apos;ll send a reminder 7 days before your
            30-day window ends letting you know your intake link and details will be deleted—you
            can choose whether to submit.
          </p>
        )}
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} noValidate className="mt-5 space-y-4">
        <div>
          <label
            htmlFor="intake-contact-name"
            className="mb-1.5 block text-xs font-semibold text-navy-950"
          >
            Full name <span className="text-red-600">*</span>
          </label>
          <div className="relative">
            <User
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400"
              aria-hidden
            />
            <input
              id="intake-contact-name"
              name="name"
              type="text"
              autoComplete="name"
              required
              disabled={saving}
              placeholder="Jane Doe"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (fieldErrors.name) {
                  setFieldErrors((prev) => ({ ...prev, name: undefined }));
                }
              }}
              aria-invalid={Boolean(fieldErrors.name)}
              aria-describedby={fieldErrors.name ? "intake-contact-name-error" : undefined}
              className="w-full rounded-xl border border-navy-950/15 bg-white py-2.5 pl-10 pr-3.5 text-[15px] text-navy-950 placeholder:text-ink-400 transition-colors focus:border-navy-950/50 focus:outline-none disabled:opacity-60"
            />
          </div>
          {fieldErrors.name && (
            <p id="intake-contact-name-error" role="alert" className="mt-1 text-xs text-red-700">
              {fieldErrors.name}
            </p>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="intake-contact-email"
              className="mb-1.5 block text-xs font-semibold text-navy-950"
            >
              Email address <span className="text-red-600">*</span>
            </label>
            <div className="relative">
              <Mail
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400"
                aria-hidden
              />
              <input
                id="intake-contact-email"
                name="email"
                type="email"
                autoComplete="email"
                required
                disabled={saving}
                placeholder="jane@example.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (fieldErrors.email) {
                    setFieldErrors((prev) => ({ ...prev, email: undefined }));
                  }
                }}
                aria-invalid={Boolean(fieldErrors.email)}
                aria-describedby={fieldErrors.email ? "intake-contact-email-error" : undefined}
                className="w-full rounded-xl border border-navy-950/15 bg-white py-2.5 pl-10 pr-3.5 text-[15px] text-navy-950 placeholder:text-ink-400 transition-colors focus:border-navy-950/50 focus:outline-none disabled:opacity-60"
              />
            </div>
            {fieldErrors.email && (
              <p id="intake-contact-email-error" role="alert" className="mt-1 text-xs text-red-700">
                {fieldErrors.email}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="intake-contact-phone"
              className="mb-1.5 block text-xs font-semibold text-navy-950"
            >
              Phone number <span className="text-red-600">*</span>
            </label>
            <div className="relative">
              <Phone
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400"
                aria-hidden
              />
              <input
                id="intake-contact-phone"
                name="phone"
                type="tel"
                autoComplete="tel"
                required
                disabled={saving}
                placeholder="(555) 123-4567"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  if (fieldErrors.phone) {
                    setFieldErrors((prev) => ({ ...prev, phone: undefined }));
                  }
                }}
                aria-invalid={Boolean(fieldErrors.phone)}
                aria-describedby={fieldErrors.phone ? "intake-contact-phone-error" : undefined}
                className="w-full rounded-xl border border-navy-950/15 bg-white py-2.5 pl-10 pr-3.5 text-[15px] text-navy-950 placeholder:text-ink-400 transition-colors focus:border-navy-950/50 focus:outline-none disabled:opacity-60"
              />
            </div>
            {fieldErrors.phone && (
              <p id="intake-contact-phone-error" role="alert" className="mt-1 text-xs text-red-700">
                {fieldErrors.phone}
              </p>
            )}
          </div>
        </div>

        {formError && (
          <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
            {formError}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-navy-950 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-navy-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-950/40 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                Saving…
              </>
            ) : (
              <>
                {isEditing ? "Save contact details" : "Continue to intake"}
                <ArrowRight className="h-4 w-4" aria-hidden />
              </>
            )}
          </button>

          {isEditing && onCancel && (
            <button
              type="button"
              disabled={saving}
              onClick={onCancel}
              className="rounded-xl border border-navy-950/15 bg-white px-4 py-2.5 text-sm font-medium text-ink-700 transition-colors hover:bg-navy-950/[0.04] disabled:opacity-60"
            >
              Cancel
            </button>
          )}
        </div>

        <p className="flex items-center gap-1.5 text-xs text-ink-500">
          <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden />
          Shared privately with {firmName} only.
        </p>
      </form>
    </div>
  );
}

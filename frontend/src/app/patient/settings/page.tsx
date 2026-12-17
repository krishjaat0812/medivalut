"use client";

import { useEffect, useState } from "react";
import { Save, UserRound } from "lucide-react";
import { PageHeader } from "@/components/dashboard/DashboardShell";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { ErrorState, Skeleton } from "@/components/ui/Primitives";
import { useToast } from "@/components/ui/Toast";
import { errorMessage, patientApi } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { PatientProfile } from "@/lib/types";
import { useApi } from "@/lib/useApi";

const BLOOD_GROUPS = ["", "A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

export default function PatientSettingsPage() {
  const { toast } = useToast();
  const { user, refresh } = useAuth();
  const { data, loading, error, reload } = useApi<PatientProfile>(() => patientApi.me(), []);
  const [form, setForm] = useState({
    full_name: "",
    date_of_birth: "",
    blood_group: "",
    phone: "",
    address: "",
    emergency_contact: "",
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (data) {
      setForm({
        full_name: data.full_name || data.name || "",
        date_of_birth: data.date_of_birth ? data.date_of_birth.slice(0, 10) : "",
        blood_group: data.blood_group || "",
        phone: data.phone || "",
        address: data.address || "",
        emergency_contact: data.emergency_contact || "",
      });
    }
  }, [data]);

  function set<K extends keyof typeof form>(key: K, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.full_name.trim()) {
      toast({ kind: "error", title: "Name is required", description: "Enter your full name so doctors can identify you." });
      return;
    }
    setSaving(true);
    try {
      await patientApi.update({
        full_name: form.full_name.trim(),
        date_of_birth: form.date_of_birth,
        blood_group: form.blood_group,
        phone: form.phone.trim(),
        address: form.address.trim(),
        emergency_contact: form.emergency_contact.trim(),
      });
      toast({ kind: "success", title: "Profile saved", description: "Your patient details were updated." });
      reload();
      refresh();
    } catch (err) {
      toast({ kind: "error", title: "Could not save profile", description: errorMessage(err) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Settings"
        description="Your patient profile. These details stay in your vault and are never shared automatically."
      />

      {error ? (
        <div className="mb-5">
          <ErrorState message={error} onRetry={reload} />
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-[1fr_300px]">
        <form onSubmit={onSubmit} className="surface-card p-5 sm:p-6">
          <div className="mb-5 flex items-center gap-3 border-b border-line/[0.07] pb-4">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-mint/20 bg-mint/[0.07] text-mint">
              <UserRound className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-semibold text-fg">Patient profile</p>
              <p className="text-xs text-muted">Stored through GET and PUT /patients/me.</p>
            </div>
          </div>

          {loading ? (
            <div className="space-y-4">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : (
            <div className="space-y-4">
              <Input
                label="Full name"
                value={form.full_name}
                onChange={(e) => set("full_name", e.target.value)}
                placeholder="Asha Verma"
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Date of birth"
                  type="date"
                  value={form.date_of_birth}
                  onChange={(e) => set("date_of_birth", e.target.value)}
                />
                <div>
                  <label htmlFor="blood-group" className="mb-1.5 block text-[13px] font-medium text-sub">
                    Blood group
                  </label>
                  <select
                    id="blood-group"
                    value={form.blood_group}
                    onChange={(e) => set("blood_group", e.target.value)}
                    className="field"
                  >
                    {BLOOD_GROUPS.map((b) => (
                      <option key={b} value={b}>
                        {b || "Not set"}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Phone"
                  type="tel"
                  value={form.phone}
                  onChange={(e) => set("phone", e.target.value)}
                  placeholder="+91 98765 43210"
                />
                <Input
                  label="Emergency contact"
                  value={form.emergency_contact}
                  onChange={(e) => set("emergency_contact", e.target.value)}
                  placeholder="Name and phone number"
                />
              </div>
              <Input
                label="Address"
                value={form.address}
                onChange={(e) => set("address", e.target.value)}
                placeholder="City, state"
              />
              <div className="flex justify-end border-t border-line/[0.07] pt-4">
                <Button type="submit" loading={saving}>
                  <Save className="h-4 w-4" />
                  {saving ? "Saving…" : "Save changes"}
                </Button>
              </div>
            </div>
          )}
        </form>

        <aside className="space-y-4">
          <div className="surface-card p-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">Account</p>
            <dl className="mt-3 space-y-3 text-sm">
              <div>
                <dt className="text-xs text-muted">Email</dt>
                <dd className="mt-0.5 break-all text-fg">{user?.email || "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Role</dt>
                <dd className="mt-0.5 capitalize text-fg">{user?.role || "patient"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Account ID</dt>
                <dd className="mt-0.5 break-all font-mono text-xs text-sub">{user?.id || "—"}</dd>
              </div>
            </dl>
          </div>
          <div className="rounded-2xl border border-line/[0.08] bg-line/[0.02] p-5 text-xs leading-relaxed text-sub">
            <p className="font-medium text-fg">About privacy</p>
            <p className="mt-1.5">
              Your profile is visible only to you. A doctor sees only the claims you approve, and you can revoke access
              at any time from My Consents.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}

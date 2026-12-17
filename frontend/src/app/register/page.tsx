"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AlertCircle, Lock, Mail, Stethoscope, User, UserRound } from "lucide-react";
import { AuthShell } from "@/components/auth/AuthShell";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { Role } from "@/lib/types";
import { cn } from "@/lib/utils";

interface FieldErrors {
  name?: string;
  email?: string;
  password?: string;
  confirm?: string;
}

export default function RegisterPage() {
  const router = useRouter();
  const { user, ready, register } = useAuth();
  const [role, setRole] = useState<Role>("patient");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (ready && user) {
      router.replace(user.role === "doctor" ? "/doctor" : "/patient");
    }
  }, [ready, user, router]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    const next: FieldErrors = {};
    if (!name.trim()) next.name = role === "doctor" ? "Enter your full name and title." : "Enter your full name.";
    else if (name.trim().length < 2) next.name = "Name is too short.";
    if (!email.trim()) next.email = "Enter your email address.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) next.email = "Enter a valid email address.";
    if (!password) next.password = "Create a password.";
    else if (password.length < 8) next.password = "Use at least 8 characters.";
    if (!confirm) next.confirm = "Repeat your password.";
    else if (confirm !== password) next.confirm = "Passwords do not match.";
    setErrors(next);
    if (Object.keys(next).length) return;

    setLoading(true);
    try {
      const account = await register({
        name: name.trim(),
        email: email.trim(),
        password,
        role,
      });
      router.replace(account.role === "doctor" ? "/doctor" : "/patient");
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell
      title="Create your account"
      subtitle="Open a private vault as a patient, or a workspace as a doctor."
      footer={
        <>
          Already have an account?{" "}
          <Link href="/login" className="font-medium text-mint transition hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {formError ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-red-400/25 bg-red-400/[0.06] px-3.5 py-3 text-[13px] text-red-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span className="leading-relaxed">{formError}</span>
          </div>
        ) : null}

        <fieldset>
          <legend className="mb-1.5 text-[13px] font-medium text-sub">I am joining as</legend>
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Account type">
            {(
              [
                { value: "patient", label: "Patient", icon: UserRound },
                { value: "doctor", label: "Doctor", icon: Stethoscope },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const active = role === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setRole(opt.value)}
                  className={cn(
                    "flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-left text-[13px] font-medium transition",
                    active
                      ? "border-mint/45 bg-mint/[0.08] text-fg shadow-[0_0_0_3px_rgba(98,230,196,0.08)]"
                      : "border-line/[0.09] bg-line/[0.02] text-sub hover:border-line/[0.18] hover:text-fg"
                  )}
                >
                  <Icon className={cn("h-4 w-4", active ? "text-mint" : "text-muted")} />
                  {opt.label}
                </button>
              );
            })}
          </div>
        </fieldset>

        <Input
          label={role === "doctor" ? "Full name and title" : "Full name"}
          placeholder={role === "doctor" ? "Dr. Asha Verma" : "Asha Verma"}
          autoComplete="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={errors.name}
          icon={<User className="h-4 w-4" />}
        />
        <Input
          label="Email address"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={errors.email}
          icon={<Mail className="h-4 w-4" />}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Password"
            type="password"
            autoComplete="new-password"
            placeholder="At least 8 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={errors.password}
            icon={<Lock className="h-4 w-4" />}
          />
          <Input
            label="Confirm password"
            type="password"
            autoComplete="new-password"
            placeholder="Repeat password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            error={errors.confirm}
            icon={<Lock className="h-4 w-4" />}
          />
        </div>

        <Button type="submit" size="lg" loading={loading} className="mt-2 w-full">
          {loading ? "Creating your account…" : "Create account"}
        </Button>
        <p className="text-center text-xs leading-relaxed text-muted">
          By continuing you agree to keep your password private. MediVault never asks for your
          encryption keys in chat or email.
        </p>
      </form>
    </AuthShell>
  );
}

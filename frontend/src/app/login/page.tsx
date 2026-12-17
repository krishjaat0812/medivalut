"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AlertCircle, Lock, Mail } from "lucide-react";
import { AuthShell } from "@/components/auth/AuthShell";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { Role } from "@/lib/types";

export default function LoginPage() {
  const router = useRouter();
  const { user, ready, login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [next, setNext] = useState<string | null>(null);

  const demoPatientEmail = process.env.NEXT_PUBLIC_DEMO_PATIENT_EMAIL;
  const demoPatientPassword = process.env.NEXT_PUBLIC_DEMO_PATIENT_PASSWORD;
  const demoDoctorEmail = process.env.NEXT_PUBLIC_DEMO_DOCTOR_EMAIL;
  const demoDoctorPassword = process.env.NEXT_PUBLIC_DEMO_DOCTOR_PASSWORD;
  const hasPatientDemo = !!demoPatientEmail && !!demoPatientPassword;
  const hasDoctorDemo = !!demoDoctorEmail && !!demoDoctorPassword;

  useEffect(() => {
    try {
      const raw = new URLSearchParams(window.location.search).get("next");
      if (raw && raw.startsWith("/") && !raw.startsWith("//")) setNext(raw);
    } catch {
      /* ignore */
    }
  }, []);

  function targetFor(role: Role) {
    if (next === "/demo") return "/demo";
    if (next && role === "doctor" && next.startsWith("/doctor")) return next;
    if (next && role === "patient" && next.startsWith("/patient")) return next;
    return role === "doctor" ? "/doctor" : "/patient";
  }

  useEffect(() => {
    if (ready && user) {
      router.replace(targetFor(user.role));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, user, next, router]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    const nextErrors: { email?: string; password?: string } = {};
    if (!email.trim()) nextErrors.email = "Enter your email address.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) nextErrors.email = "Enter a valid email address.";
    if (!password) nextErrors.password = "Enter your password.";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    setLoading(true);
    try {
      const account = await login(email.trim(), password);
      router.replace(targetFor(account.role));
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  async function quickLogin(kind: "patient" | "doctor") {
    const creds =
      kind === "patient"
        ? { email: demoPatientEmail, password: demoPatientPassword }
        : { email: demoDoctorEmail, password: demoDoctorPassword };
    if (!creds.email || !creds.password) return;
    setFormError(null);
    setErrors({});
    setEmail(creds.email);
    setPassword(creds.password);
    setLoading(true);
    try {
      const account = await login(creds.email, creds.password);
      router.replace(targetFor(account.role));
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to your health vault or doctor workspace."
      footer={
        <>
          New to MediVault?{" "}
          <Link href="/register" className="font-medium text-mint transition hover:underline">
            Create an account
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
        <Input
          label="Password"
          type="password"
          autoComplete="current-password"
          placeholder="Enter your password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors.password}
          icon={<Lock className="h-4 w-4" />}
        />

        <Button type="submit" size="lg" loading={loading} className="mt-2 w-full">
          {loading ? "Signing in…" : "Sign in"}
        </Button>

        {hasPatientDemo || hasDoctorDemo ? (
          <div className="rounded-xl border border-line/[0.08] bg-line/[0.02] p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">Quick demo login</p>
            <p className="mt-1 text-[11px] leading-relaxed text-muted">
              Signs in with real backend credentials from your environment. No fake session.
            </p>
            <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
              {hasPatientDemo ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="flex-1"
                  disabled={loading}
                  onClick={() => quickLogin("patient")}
                >
                  Patient demo login
                </Button>
              ) : null}
              {hasDoctorDemo ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="flex-1"
                  disabled={loading}
                  onClick={() => quickLogin("doctor")}
                >
                  Doctor demo login
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}

        <p className="text-center text-xs text-muted">
          Your role is detected from your account. Patients and doctors sign in here.
        </p>
      </form>
    </AuthShell>
  );
}

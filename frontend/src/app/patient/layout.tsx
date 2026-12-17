"use client";

import {
  Activity,
  FileText,
  Inbox,
  LayoutDashboard,
  Settings,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { DashboardShell, type NavItem } from "@/components/dashboard/DashboardShell";

const NAV: NavItem[] = [
  { label: "Overview", href: "/patient", icon: LayoutDashboard },
  { label: "My Health Records", href: "/patient/records", icon: FileText },
  { label: "Access Requests", href: "/patient/requests", icon: Inbox },
  { label: "My Consents", href: "/patient/consents", icon: UserCheck },
  { label: "ZK Proofs", href: "/patient/proofs", icon: ShieldCheck },
  { label: "Activity & Audit", href: "/patient/audit", icon: Activity },
  { label: "Security & Trust", href: "/patient/security", icon: ShieldAlert },
  { label: "Settings", href: "/patient/settings", icon: Settings },
];

export default function PatientLayout({ children }: { children: React.ReactNode }) {
  return (
    <DashboardShell role="patient" roleLabel="Patient vault" nav={NAV}>
      {children}
    </DashboardShell>
  );
}

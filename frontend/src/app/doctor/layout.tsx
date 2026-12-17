"use client";

import { History, LayoutDashboard, Send, ShieldAlert, ShieldCheck, UserRound } from "lucide-react";
import { DashboardShell, type NavItem } from "@/components/dashboard/DashboardShell";

const NAV: NavItem[] = [
  { label: "Overview", href: "/doctor", icon: LayoutDashboard },
  { label: "Patient Requests", href: "/doctor/requests", icon: Send },
  { label: "Verified Proofs", href: "/doctor/proofs", icon: ShieldCheck },
  { label: "Access History", href: "/doctor/history", icon: History },
  { label: "Security & Trust", href: "/doctor/security", icon: ShieldAlert },
  { label: "Profile", href: "/doctor/profile", icon: UserRound },
];

export default function DoctorLayout({ children }: { children: React.ReactNode }) {
  return (
    <DashboardShell role="doctor" roleLabel="Doctor workspace" nav={NAV}>
      {children}
    </DashboardShell>
  );
}

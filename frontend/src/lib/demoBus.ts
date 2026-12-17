"use client";

import { useEffect } from "react";
import type { ProofPayload } from "./types";

export type DemoEventType =
  | "consent-requested"
  | "consent-approved"
  | "consent-denied"
  | "access-revoked"
  | "proof-generated"
  | "proof-sent"
  | "proof-verified"
  | "proof-rejected"
  | "record-updated";

export interface DemoEvent {
  type: DemoEventType;
  at: string;
  detail?: Record<string, unknown>;
}

const EVENT_NAME = "mv:demo-event";
const EVENTS_KEY = "mv_demo_events";
const PROOF_KEY = "mv_demo_proof";
const MAX_EVENTS = 25;

function safeStorage(): Storage | null {
  try {
    if (typeof window === "undefined") return null;
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function emitDemoEvent(type: DemoEventType, detail?: Record<string, unknown>) {
  if (typeof window === "undefined") return;
  const event: DemoEvent = { type, at: new Date().toISOString(), detail };
  try {
    const prev = getDemoEvents();
    const next = [...prev, event].slice(-MAX_EVENTS);
    safeStorage()?.setItem(EVENTS_KEY, JSON.stringify(next));
  } catch {
    /* storage full or blocked; the live event still fires */
  }
  window.dispatchEvent(new CustomEvent<DemoEvent>(EVENT_NAME, { detail: event }));
  try {
    const channel = new BroadcastChannel("mv-demo");
    channel.postMessage(event);
    channel.close();
  } catch {
    /* BroadcastChannel is optional */
  }
}

export function getDemoEvents(): DemoEvent[] {
  try {
    const raw = safeStorage()?.getItem(EVENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as DemoEvent[]) : [];
  } catch {
    return [];
  }
}

export function useDemoEvents(handler: (event: DemoEvent) => void) {
  useEffect(() => {
    const onEvent = (e: Event) => handler((e as CustomEvent<DemoEvent>).detail);
    window.addEventListener(EVENT_NAME, onEvent);
    let channel: BroadcastChannel | null = null;
    try {
      channel = new BroadcastChannel("mv-demo");
      channel.onmessage = (ev) => handler(ev.data as DemoEvent);
    } catch {
      channel = null;
    }
    return () => {
      window.removeEventListener(EVENT_NAME, onEvent);
      channel?.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handler]);
}

/** Stores the public proof payload (no private value) for the verifier pane. */
export function setLatestProof(payload: ProofPayload | null) {
  try {
    if (!payload) safeStorage()?.removeItem(PROOF_KEY);
    else safeStorage()?.setItem(PROOF_KEY, JSON.stringify(payload));
  } catch {
    /* ignore */
  }
}

export function getLatestProof(): ProofPayload | null {
  try {
    const raw = safeStorage()?.getItem(PROOF_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ProofPayload;
    if (!parsed || !parsed.proof) return null;
    return parsed;
  } catch {
    return null;
  }
}

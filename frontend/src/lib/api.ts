import type {
  AuditLog,
  AuditVerification,
  AuthResponse,
  Consent,
  HealthRecord,
  PatientProfile,
  PolicyResult,
  ProofGenResult,
  ProofPayload,
  ProofSendResult,
  ProofVerifyResult,
  RecordAuthorization,
  Role,
  SystemHealth,
  User,
  ZkResult,
} from "./types";

export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:8000"
).replace(/\/+$/, "");

const TOKEN_KEY = "mv_token";
const USER_KEY = "mv_user";

export class ApiError extends Error {
  status: number;
  detail!: string;
  constructor(status: number, detail: string) {
    super(detail);
    this.name = "ApiError";
    this.status = status;
  }
}

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function setSession(token: string, user: User) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(TOKEN_KEY, token);
  window.localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearSession() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(TOKEN_KEY);
  window.localStorage.removeItem(USER_KEY);
}

export function getStoredUser(): User | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as User) : null;
  } catch {
    return null;
  }
}

function extractDetail(body: unknown, fallback: string): string {
  if (typeof body === "string" && body.trim()) return body;
  if (body && typeof body === "object") {
    const b = body as Record<string, unknown>;
    if (typeof b.detail === "string") return b.detail;
    if (Array.isArray(b.detail)) {
      // FastAPI validation error list
      return b.detail
        .map((d) => {
          const item = d as { loc?: unknown[]; msg?: string };
          const field = Array.isArray(item.loc) ? item.loc[item.loc.length - 1] : "";
          return [field, item.msg].filter(Boolean).join(": ");
        })
        .join(", ");
    }
    if (typeof b.message === "string") return b.message;
    if (typeof b.error === "string") return b.error;
  }
  return fallback;
}

interface RequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
  auth?: boolean;
  rawBody?: BodyInit;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { body, auth = true, rawBody, headers, ...rest } = options;
  const finalHeaders: Record<string, string> = { Accept: "application/json" };
  if (headers instanceof Headers) {
    headers.forEach((v, k) => (finalHeaders[k] = v));
  } else if (Array.isArray(headers)) {
    headers.forEach(([k, v]) => (finalHeaders[k] = v));
  } else if (headers) {
    Object.assign(finalHeaders, headers);
  }

  const isForm = typeof FormData !== "undefined" && rawBody instanceof FormData;
  if (!isForm) finalHeaders["Content-Type"] = "application/json";

  if (auth) {
    const token = getToken();
    if (token) finalHeaders.Authorization = `Bearer ${token}`;
  }

  let payload: BodyInit | undefined = rawBody;
  if (payload === undefined && body !== undefined) payload = JSON.stringify(body);

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      ...rest,
      headers: finalHeaders,
      body: payload,
    });
  } catch {
    throw new ApiError(0, "Cannot reach the backend. Check that the FastAPI server is running.");
  }

  if (res.status === 401 && auth) {
    clearSession();
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event("mv:unauthorized"));
    }
  }

  if (res.status === 204) return undefined as T;

  const text = await res.text();
  let parsed: unknown = undefined;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = text;
    }
  }

  if (!res.ok) {
    throw new ApiError(res.status, extractDetail(parsed, `Request failed (${res.status})`));
  }
  return parsed as T;
}

/* ------------------------------ normalizers ------------------------------ */

function asRecord(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" ? (v as Record<string, unknown>) : {};
}

function str(...vals: unknown[]): string | undefined {
  for (const v of vals) {
    if (typeof v === "string" && v.length > 0) return v;
    if (typeof v === "number") return String(v);
  }
  return undefined;
}

function listFrom(raw: unknown, keys: string[]): unknown[] {
  if (Array.isArray(raw)) return raw;
  const r = asRecord(raw);
  for (const k of keys) {
    if (Array.isArray(r[k])) return r[k] as unknown[];
  }
  return [];
}

export const ROLE_PATIENT: Role = "patient";

export function normalizeRole(role: unknown): Role {
  const r = String(role || "").toLowerCase();
  return r.includes("doctor") || r.includes("physician") || r === "clinician" ? "doctor" : "patient";
}

export function normalizeUser(raw: unknown): User {
  const r = asRecord(raw);
  const roleRaw = r.role ?? r.user_role ?? r.user_type ?? r.type;
  return {
    id: str(r.id, r.user_id, r.uuid) ?? "",
    name: str(r.full_name, r.name, r.username) ?? str(r.email) ?? "Account",
    email: str(r.email) ?? "",
    role: normalizeRole(roleRaw),
    raw,
  };
}

function normalizeAuth(raw: unknown): AuthResponse {
  const r = asRecord(raw);
  const token = str(r.access_token, r.token, r.accessToken, r.jwt) ?? "";
  const userRaw = r.user ?? r.data ?? r;
  return {
    access_token: token,
    token_type: str(r.token_type, r.tokenType) ?? "bearer",
    user: normalizeUser(userRaw),
  };
}

function normalizeProfile(raw: unknown): PatientProfile {
  const r = asRecord(raw);
  const src = r.profile ?? r.patient ?? r;
  const s = asRecord(src);
  const fhirRaw = s.fhir_r4 ?? s.fhir_enabled ?? s.fhir ?? r.fhir_r4 ?? r.fhir_enabled;
  return {
    id: str(s.id, s.patient_id, s.user_id),
    full_name: str(s.full_name, s.name),
    name: str(s.name, s.full_name),
    email: str(s.email),
    abha_id: str(s.abha_id, s.abha, s.abha_number, s.health_id, s.healthId, r.abha_id),
    hospital: str(s.hospital, s.hospital_name, s.connected_hospital, r.hospital, r.hospital_name),
    fhir_r4: typeof fhirRaw === "boolean" ? fhirRaw : undefined,
    date_of_birth: str(s.date_of_birth, s.dob),
    blood_group: str(s.blood_group, s.blood_type),
    phone: str(s.phone, s.phone_number),
    address: str(s.address),
    emergency_contact: str(s.emergency_contact),
    raw,
  };
}

export function normalizeAuthorization(value: unknown): RecordAuthorization | undefined {
  const v = str(value)?.toLowerCase();
  if (!v) return undefined;
  if (v.includes("full")) return "full_record";
  if (v.includes("zkp") || v.includes("proof") || v.includes("selective")) return "zkp_only";
  if (v.includes("hidden") || v.includes("private") || v.includes("none") || v.includes("block")) return "hidden";
  return undefined;
}

function normalizeRecord(raw: unknown): HealthRecord {
  const r = asRecord(raw);
  const fhir = asRecord(r.fhir ?? r.fhir_resource_json ?? r.fhir_resource);
  const fileName = str(
    r.file_name,
    r.filename,
    r.original_filename,
    r.name,
    r.title,
    asRecord(r.file).name
  );
  const id = str(r.id, r.record_id, r.uuid) ?? "";
  const fhirJson = Object.keys(fhir).length ? fhir : undefined;
  const sensitiveRaw = r.sensitive ?? r.is_sensitive ?? r.sensitive_record;
  return {
    id,
    title: str(r.title, r.name, fileName) ?? "Health record",
    file_name: fileName,
    file_type: str(r.file_type, r.mime_type, r.content_type, r.type),
    category: str(r.category, r.record_type, r.document_type),
    size_bytes: typeof r.size_bytes === "number" ? r.size_bytes : typeof r.size === "number" ? r.size : undefined,
    encrypted: typeof r.encrypted === "boolean" ? r.encrypted : typeof r.is_encrypted === "boolean" ? r.is_encrypted : undefined,
    status: str(r.status),
    created_at: str(r.created_at, r.uploaded_at, r.createdAt),
    hospital: str(r.hospital, r.hospital_name, r.issuer, r.facility, r.provider),
    fhir_resource_type: str(r.fhir_resource_type, r.resource_type, r.fhir_type, fhir.resourceType),
    fhir_resource_id: str(r.fhir_resource_id, r.fhir_id, r.fhir_resourceId, fhir.id),
    authorization:
      normalizeAuthorization(r.authorization) ??
      normalizeAuthorization(r.access_policy) ??
      normalizeAuthorization(r.disclosure) ??
      normalizeAuthorization(r.visibility),
    sensitive: typeof sensitiveRaw === "boolean" ? sensitiveRaw : undefined,
    fhir: fhirJson,
    raw,
  };
}

function normalizeConsent(raw: unknown): Consent {
  const r = asRecord(raw);
  const doctor = asRecord(r.doctor);
  const patient = asRecord(r.patient);
  return {
    id: str(r.id, r.consent_id, r.request_id, r.uuid) ?? "",
    patient_id: str(r.patient_id, patient.id),
    doctor_id: str(r.doctor_id, doctor.id),
    doctor_name: str(r.doctor_name, doctor.full_name, doctor.name, r.requested_by_name),
    patient_name: str(r.patient_name, patient.full_name, patient.name),
    record_id: str(r.record_id),
    record_title: str(r.record_title, r.record_name, asRecord(r.record).title),
    claim: str(r.claim, r.claim_type, r.requested_claim),
    scope: str(r.scope, r.requested_scope),
    requested_information: str(r.requested_information, r.information_requested, r.data_requested),
    purpose: str(r.purpose, r.reason),
    disclosure: str(r.disclosure, r.disclosure_mode, r.access_mode, r.mode),
    status: (str(r.status) ?? "pending").toLowerCase(),
    expires_at: str(r.expires_at, r.expiry, r.expires_on),
    created_at: str(r.created_at, r.requested_at, r.createdAt),
    raw,
  };
}

function normalizeZk(raw: unknown): ZkResult {
  const r = asRecord(raw);
  const inner = asRecord(r.result ?? r.data);
  const src = Object.keys(inner).length ? inner : r;
  const verified =
    typeof src.verified === "boolean"
      ? src.verified
      : typeof src.valid === "boolean"
        ? src.valid
        : typeof src.success === "boolean"
          ? src.success
          : false;
  return {
    verified,
    proof_id: str(src.proof_id, src.proofId, r.proof_id, r.id),
    message: str(src.message, r.message),
    claim: str(src.claim, r.claim),
    threshold: (src.threshold ?? r.threshold) as number | string | undefined,
    raw,
  };
}

function normalizeAudit(raw: unknown): AuditLog {
  const r = asRecord(raw);
  return {
    id: str(r.id, r.log_id, r.uuid) ?? "",
    action: str(r.action, r.event, r.event_type, r.type) ?? "event",
    actor: str(r.actor, r.user_name, r.actor_name, r.performed_by, asRecord(r.user).name),
    actor_role: str(r.actor_role, r.role, asRecord(r.user).role),
    target: str(r.target, r.resource, r.entity, r.record_id, r.consent_id),
    details: str(r.details, r.description, r.message),
    created_at: str(r.created_at, r.timestamp, r.time),
    hash: str(r.hash, r.tx_hash, r.digest),
    raw,
  };
}

/* --------------------------------- AUTH --------------------------------- */

export const authApi = {
  async register(input: {
    name: string;
    email: string;
    password: string;
    role: Role;
    extra?: Record<string, string>;
  }): Promise<AuthResponse> {
    const raw = await request<unknown>("/auth/register", {
      method: "POST",
      auth: false,
      body: {
        name: input.name,
        email: input.email,
        password: input.password,
        role: input.role,
        ...(input.extra ?? {}),
      },
    });
    return normalizeAuth(raw);
  },
  async login(email: string, password: string): Promise<AuthResponse> {
    const raw = await request<unknown>("/auth/login", {
      method: "POST",
      auth: false,
      body: { email, password },
    });
    return normalizeAuth(raw);
  },
  async me(): Promise<User> {
    const raw = await request<unknown>("/auth/me");
    const r = asRecord(raw);
    return normalizeUser(r.user ?? r);
  },
};

/* ------------------------------- PATIENT -------------------------------- */

export const patientApi = {
  async me(): Promise<PatientProfile> {
    return normalizeProfile(await request<unknown>("/patients/me"));
  },
  async update(input: Partial<PatientProfile>): Promise<PatientProfile> {
    const body: Record<string, unknown> = {
      full_name: input.full_name,
      name: input.full_name,
      date_of_birth: input.date_of_birth || undefined,
      blood_group: input.blood_group || undefined,
      phone: input.phone || undefined,
      address: input.address || undefined,
      emergency_contact: input.emergency_contact || undefined,
    };
    const raw = await request<unknown>("/patients/me", { method: "PUT", body });
    return normalizeProfile(raw);
  },
};

/* ------------------------------- RECORDS -------------------------------- */

export const recordsApi = {
  async list(): Promise<HealthRecord[]> {
    const raw = await request<unknown>("/records");
    return listFrom(raw, ["items", "records", "data", "results"]).map(normalizeRecord);
  },
  async get(id: string): Promise<HealthRecord> {
    return normalizeRecord(await request<unknown>(`/records/${encodeURIComponent(id)}`));
  },
  async upload(file: File, extra?: { title?: string; category?: string }): Promise<HealthRecord> {
    const form = new FormData();
    form.append("file", file);
    if (extra?.title) form.append("title", extra.title);
    if (extra?.category) form.append("category", extra.category);
    const raw = await request<unknown>("/records/upload", { method: "POST", rawBody: form });
    return normalizeRecord(asRecord(raw).record ?? raw);
  },
  async remove(id: string): Promise<void> {
    await request<unknown>(`/records/${encodeURIComponent(id)}`, { method: "DELETE" });
  },
  async updateAuthorization(id: string, authorization: RecordAuthorization): Promise<HealthRecord> {
    const raw = await request<unknown>(`/records/${encodeURIComponent(id)}/authorization`, {
      method: "PATCH",
      body: { authorization },
    });
    return normalizeRecord(asRecord(raw).record ?? raw);
  },
  async revokeAccess(id: string): Promise<HealthRecord> {
    const raw = await request<unknown>(`/records/${encodeURIComponent(id)}/revoke`, {
      method: "POST",
      body: {},
    });
    return normalizeRecord(asRecord(raw).record ?? raw);
  },
};

/* ------------------------------- CONSENTS ------------------------------- */

export const consentsApi = {
  async request(input: {
    patient_id?: string;
    doctor_id?: string;
    record_id?: string;
    claim: string;
    purpose: string;
    expires_at?: string;
  }): Promise<Consent> {
    const body: Record<string, unknown> = {
      patient_id: input.patient_id,
      doctor_id: input.doctor_id,
      record_id: input.record_id,
      claim: input.claim,
      purpose: input.purpose,
      expires_at: input.expires_at,
    };
    const raw = await request<unknown>("/consents/request", { method: "POST", body });
    return normalizeConsent(asRecord(raw).consent ?? raw);
  },
  async pending(): Promise<Consent[]> {
    const raw = await request<unknown>("/consents/pending");
    return listFrom(raw, ["items", "consents", "requests", "data", "results"]).map(normalizeConsent);
  },
  async history(): Promise<Consent[]> {
    const raw = await request<unknown>("/consents/history");
    return listFrom(raw, ["items", "consents", "history", "data", "results"]).map(normalizeConsent);
  },
  async approve(id: string): Promise<Consent> {
    const raw = await request<unknown>(`/consents/${encodeURIComponent(id)}/approve`, {
      method: "POST",
      body: {},
    });
    return normalizeConsent(asRecord(raw).consent ?? raw);
  },
  async deny(id: string): Promise<Consent> {
    const raw = await request<unknown>(`/consents/${encodeURIComponent(id)}/deny`, {
      method: "POST",
      body: {},
    });
    return normalizeConsent(asRecord(raw).consent ?? raw);
  },
  async revoke(id: string): Promise<Consent> {
    const raw = await request<unknown>(`/consents/${encodeURIComponent(id)}/revoke`, {
      method: "POST",
      body: {},
    });
    return normalizeConsent(asRecord(raw).consent ?? raw);
  },
};

/* ---------------------------------- ZKP --------------------------------- */

export const zkpApi = {
  async verify(input: {
    claim: string;
    threshold: number;
    private_value: number;
    operator?: string;
  }): Promise<ZkResult> {
    const raw = await request<unknown>("/zkp/verify", {
      method: "POST",
      body: {
        claim: input.claim,
        threshold: input.threshold,
        private_value: input.private_value,
        operator: input.operator ?? ">=",
      },
    });
    return normalizeZk(raw);
  },
};

/* ---------------------------- GROTH16 / SYSTEM --------------------------- */

function boolFrom(...vals: unknown[]): boolean | null {
  for (const v of vals) {
    if (typeof v === "boolean") return v;
    if (typeof v === "string") {
      const s = v.toLowerCase();
      if (["ready", "ok", "true", "loaded", "available", "up"].includes(s)) return true;
      if (["not_ready", "unavailable", "false", "down", "error", "missing"].includes(s)) return false;
    }
  }
  return null;
}

export const systemApi = {
  /** Reads the FastAPI health endpoint. Never assumes the backend is up. */
  async health(): Promise<SystemHealth> {
    try {
      const raw = await request<unknown>("/health", { auth: false, method: "GET" });
      const r = asRecord(raw);
      const zkp = asRecord(r.zkp ?? r.groth16 ?? r.zkp_engine ?? r.prover ?? r.engine);
      return {
        reachable: true,
        status: str(r.status, r.state, r.message),
        groth16Ready: boolFrom(
          r.groth16_ready,
          r.zkp_ready,
          r.zkp_engine_ready,
          zkp.ready,
          zkp.status,
          r.groth16,
          r.zkp
        ),
        raw,
      };
    } catch (err) {
      return { reachable: false, groth16Ready: false };
    }
  },
};

export async function postRaw(
  path: string,
  body: unknown
): Promise<{ ok: boolean; status: number; json: unknown; text: string }> {
  const headers: Record<string, string> = { Accept: "application/json", "Content-Type": "application/json" };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, { method: "POST", headers, body: JSON.stringify(body) });
  } catch {
    throw new ApiError(0, "Cannot reach the backend. Check that the FastAPI server is running.");
  }
  const text = await res.text();
  let json: unknown = undefined;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = undefined;
    }
  }
  return { ok: res.ok, status: res.status, json, text };
}

function extractProof(r: Record<string, unknown>) {
  const inner = asRecord(r.proof ?? r.groth16_proof ?? r.groth16 ?? r.result ?? r.data);
  const src = Object.keys(inner).length ? inner : r;
  const pi_a = src.pi_a ?? src.piA;
  const pi_b = src.pi_b ?? src.piB;
  const pi_c = src.pi_c ?? src.piC;
  if (pi_a === undefined || pi_b === undefined || pi_c === undefined) return undefined;
  return { pi_a, pi_b, pi_c };
}

function numFrom(...vals: unknown[]): number | undefined {
  for (const v of vals) {
    if (typeof v === "number" && Number.isFinite(v)) return v;
    if (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v))) return Number(v);
  }
  return undefined;
}

export const groth16Api = {
  /** POST /zkp/generate — real proof generation on the FastAPI backend. */
  async generate(input: {
    claim: string;
    private_value: number;
    threshold: number;
    operator: string;
  }): Promise<ProofGenResult> {
    const raw = await request<unknown>("/zkp/generate", {
      method: "POST",
      body: {
        claim: input.claim,
        private_value: input.private_value,
        threshold: input.threshold,
        operator: input.operator,
      },
    });
    const r = asRecord(raw);
    const proof = extractProof(r);
    const signalsRaw = r.publicSignals ?? r.public_signals ?? r.public_inputs ?? asRecord(r.result).publicSignals;
    const publicSignals = Array.isArray(signalsRaw) ? (signalsRaw as unknown[]) : undefined;
    const proofTimeMs = numFrom(r.proofTimeMs, r.proof_time_ms, r.time_ms, r.elapsed_ms, r.duration_ms, r.generation_time_ms);
    const proofId = str(r.proof_id, r.proofId, r.id);
    return { proof, publicSignals, proofTimeMs, proofId, raw };
  },
  /** Sends the public proof payload to the doctor side of the demo. */
  async sendToDoctor(payload: ProofPayload): Promise<ProofSendResult> {
    try {
      const res = await postRaw("/zkp/share", payload);
      return { ok: res.ok, httpStatus: res.status, body: res.json ?? res.text };
    } catch (err) {
      return { ok: false, httpStatus: 0, body: null, error: errorMessage(err) };
    }
  },
  /** POST /zkp/verify-proof — verifies a Groth16 proof with the real backend. */
  async verifyProof(payload: ProofPayload): Promise<ProofVerifyResult> {
    const res = await postRaw("/zkp/verify-proof", {
      proof: payload.proof,
      publicSignals: payload.publicSignals,
      claim: payload.claim,
      threshold: payload.threshold,
      operator: payload.operator,
    });
    const r = asRecord(res.json);
    const inner = asRecord(r.result ?? r.data);
    const src = Object.keys(inner).length ? inner : r;
    const verifiedRaw = src.verified ?? src.valid ?? src.success;
    const verified = res.ok && verifiedRaw === true;
    const verifyTimeMs = numFrom(
      src.verifyTimeMs,
      src.verify_time_ms,
      src.time_ms,
      r.verifyTimeMs,
      r.verify_time_ms
    );
    const error =
      res.ok || res.json !== undefined
        ? undefined
        : extractDetail(res.text, `Request failed (${res.status})`);
    return { ok: res.ok, httpStatus: res.status, verified, verifyTimeMs, body: res.json ?? res.text, error };
  },
};

/* --------------------------------- AUDIT -------------------------------- */

export const auditApi = {
  async logs(): Promise<AuditLog[]> {
    const raw = await request<unknown>("/audit/logs");
    return listFrom(raw, ["items", "logs", "audit_logs", "data", "results"]).map(normalizeAudit);
  },
  async verify(): Promise<AuditVerification> {
    const raw = await request<unknown>("/audit/verify");
    const r = asRecord(raw);
    const src = Object.keys(asRecord(r.result)).length ? asRecord(r.result) : r;
    const valid =
      typeof src.valid === "boolean"
        ? src.valid
        : typeof src.verified === "boolean"
          ? src.verified
          : typeof src.intact === "boolean"
            ? src.intact
            : false;
    return {
      valid,
      message: str(src.message),
      checked: typeof src.checked === "number" ? src.checked : typeof src.count === "number" ? src.count : undefined,
      raw,
    };
  },
};

/* -------------------------------- POLICY -------------------------------- */

export const policyApi = {
  async evaluate(input: {
    patient_id?: string;
    doctor_id?: string;
    record_id?: string;
    claim?: string;
    purpose?: string;
  }): Promise<PolicyResult> {
    const raw = await request<unknown>("/policy/evaluate", { method: "POST", body: input });
    const r = asRecord(raw);
    const src = Object.keys(asRecord(r.result)).length ? asRecord(r.result) : r;
    const allowed =
      typeof src.allowed === "boolean"
        ? src.allowed
        : typeof src.permitted === "boolean"
          ? src.permitted
          : typeof src.valid === "boolean"
            ? src.valid
            : false;
    return {
      allowed,
      reasons: Array.isArray(src.reasons) ? (src.reasons as string[]) : undefined,
      raw,
    };
  },
};

export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.detail;
  if (err instanceof Error) return err.message;
  return "Something went wrong.";
}

export function isApiError(err: unknown): err is ApiError {
  return err instanceof ApiError;
}


export type Role = "patient" | "doctor";

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  raw?: unknown;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface PatientProfile {
  id?: string;
  full_name?: string;
  name?: string;
  email?: string;
  abha_id?: string;
  hospital?: string;
  fhir_r4?: boolean | null;
  date_of_birth?: string;
  blood_group?: string;
  phone?: string;
  address?: string;
  emergency_contact?: string;
  raw?: unknown;
}

export type RecordAuthorization = "hidden" | "zkp_only" | "full_record";

export interface HealthRecord {
  id: string;
  title: string;
  file_name?: string;
  file_type?: string;
  category?: string;
  size_bytes?: number;
  encrypted?: boolean;
  status?: string;
  created_at?: string;
  hospital?: string;
  fhir_resource_type?: string;
  fhir_resource_id?: string;
  authorization?: RecordAuthorization;
  sensitive?: boolean;
  fhir?: unknown;
  raw?: unknown;
}

export interface Consent {
  id: string;
  patient_id?: string;
  doctor_id?: string;
  doctor_name?: string;
  patient_name?: string;
  record_id?: string;
  record_title?: string;
  claim?: string;
  scope?: string;
  requested_information?: string;
  disclosure?: string;
  purpose?: string;
  status: string;
  expires_at?: string;
  created_at?: string;
  raw?: unknown;
}

export interface ZkResult {
  verified: boolean;
  proof_id?: string;
  message?: string;
  claim?: string;
  threshold?: number | string;
  raw?: unknown;
}

export interface AuditLog {
  id: string;
  action: string;
  actor?: string;
  actor_role?: string;
  target?: string;
  details?: string;
  created_at?: string;
  hash?: string;
  raw?: unknown;
}

export interface AuditVerification {
  valid: boolean;
  message?: string;
  checked?: number;
  raw?: unknown;
}

export interface PolicyResult {
  allowed: boolean;
  reasons?: string[];
  raw?: unknown;
}

/* ------------------------------ Groth16 / ZKP ------------------------------ */

export interface SystemHealth {
  reachable: boolean;
  status?: string;
  groth16Ready?: boolean | null;
  raw?: unknown;
}

export interface Groth16Proof {
  pi_a: unknown;
  pi_b: unknown;
  pi_c: unknown;
}

export interface ProofPayload {
  claim: string;
  threshold: number;
  operator: string;
  proof: Groth16Proof;
  publicSignals: unknown[];
}

export interface ProofGenResult {
  proof?: Groth16Proof;
  publicSignals?: unknown[];
  proofTimeMs?: number;
  proofId?: string;
  raw: unknown;
}

export interface ProofVerifyResult {
  ok: boolean;
  httpStatus: number;
  verified: boolean;
  verifyTimeMs?: number;
  body: unknown;
  error?: string;
}

export interface ProofSendResult {
  ok: boolean;
  httpStatus: number;
  body: unknown;
  error?: string;
}

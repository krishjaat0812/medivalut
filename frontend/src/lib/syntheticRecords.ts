import type { HealthRecord } from "./types";

/**
 * Synthetic hospital records for the demo. These are NOT backend data and are
 * always labelled as synthetic in the UI. Never merge them into backend results.
 */
export const SYNTHETIC_DISCLAIMER =
  "Synthetic demo data. These four records are built into the frontend for the demo and were not returned by the backend.";

export const SYNTHETIC_RECORDS: HealthRecord[] = [
  {
    id: "synthetic-sms-obs-001",
    title: "HbA1c Lab Result",
    category: "laboratory",
    hospital: "SMS Hospital Jaipur",
    fhir_resource_type: "Observation",
    fhir_resource_id: "obs-sms-hba1c-001",
    authorization: "zkp_only",
    sensitive: false,
    encrypted: true,
    status: "active",
    created_at: "2026-11-02T09:15:00+05:30",
    fhir: {
      resourceType: "Observation",
      id: "obs-sms-hba1c-001",
      status: "final",
      category: [
        {
          coding: [
            {
              system: "http://terminology.hl7.org/CodeSystem/observation-category",
              code: "laboratory",
              display: "Laboratory",
            },
          ],
        },
      ],
      code: {
        coding: [{ system: "http://loinc.org", code: "4548-4", display: "Hemoglobin A1c" }],
        text: "HbA1c",
      },
      subject: { reference: "Patient/synthetic-patient-001" },
      effectiveDateTime: "2026-11-02T09:15:00+05:30",
      valueQuantity: { value: 5.8, unit: "%", system: "http://unitsofmeasure.org", code: "%" },
    },
  },
  {
    id: "synthetic-fortis-diag-002",
    title: "Lipid Profile Report",
    category: "diagnostic",
    hospital: "Fortis Escorts",
    fhir_resource_type: "DiagnosticReport",
    fhir_resource_id: "diag-fortis-lipid-002",
    authorization: "zkp_only",
    sensitive: false,
    encrypted: true,
    status: "active",
    created_at: "2026-10-18T11:40:00+05:30",
    fhir: {
      resourceType: "DiagnosticReport",
      id: "diag-fortis-lipid-002",
      status: "final",
      category: [
        {
          coding: [
            {
              system: "http://terminology.hl7.org/CodeSystem/v2-0074",
              code: "LAB",
              display: "Laboratory",
            },
          ],
        },
      ],
      code: { coding: [{ system: "http://loinc.org", code: "57698-3", display: "Lipid panel" }] },
      subject: { reference: "Patient/synthetic-patient-001" },
      effectiveDateTime: "2026-10-18T11:40:00+05:30",
      conclusion: "Synthetic demo report: LDL cholesterol 96 mg/dL.",
    },
  },
  {
    id: "synthetic-apollo-cond-003",
    title: "Hypertension Diagnosis",
    category: "condition",
    hospital: "Apollo Clinic",
    fhir_resource_type: "Condition",
    fhir_resource_id: "cond-apollo-htn-003",
    authorization: "full_record",
    sensitive: false,
    encrypted: true,
    status: "active",
    created_at: "2026-09-05T16:20:00+05:30",
    fhir: {
      resourceType: "Condition",
      id: "cond-apollo-htn-003",
      clinicalStatus: {
        coding: [{ system: "http://terminology.hl7.org/CodeSystem/condition-clinical", code: "active" }],
      },
      verificationStatus: {
        coding: [{ system: "http://terminology.hl7.org/CodeSystem/condition-ver-status", code: "confirmed" }],
      },
      code: { coding: [{ system: "http://snomed.info/sct", code: "38341003", display: "Hypertension" }] },
      subject: { reference: "Patient/synthetic-patient-001" },
      recordedDate: "2026-09-05T16:20:00+05:30",
    },
  },
  {
    id: "synthetic-aiims-obs-004",
    title: "Sensitive Mental Health Note",
    category: "sensitive",
    hospital: "AIIMS Jodhpur",
    fhir_resource_type: "Observation",
    fhir_resource_id: "obs-aiims-psych-004",
    authorization: "hidden",
    sensitive: true,
    encrypted: true,
    status: "active",
    created_at: "2026-08-21T10:05:00+05:30",
    fhir: {
      resourceType: "Observation",
      id: "obs-aiims-psych-004",
      status: "final",
      category: [
        {
          coding: [
            {
              system: "http://terminology.hl7.org/CodeSystem/observation-category",
              code: "exam",
              display: "Exam",
            },
          ],
        },
      ],
      code: { coding: [{ system: "http://loinc.org", code: "71483-0", display: "Mental health note" }], text: "Counselling note" },
      subject: { reference: "Patient/synthetic-patient-001" },
      effectiveDateTime: "2026-08-21T10:05:00+05:30",
      valueString: "Synthetic demo note. This record is hidden by default and never sent to a doctor without approval.",
    },
  },
];

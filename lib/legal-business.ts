export const LEGAL_ENTITY = {
  brand: "Bankverto",
  company: "Formaexlabs",
  city: "Mumbai, Maharashtra, India",
  address: "Mumbai, Maharashtra, India",
  grievanceOfficer: "Grievance Officer — Formaexlabs",
  grievanceEmail: "support@bankverto.com",
  supportEmail: "support@bankverto.com",
  policyVersion: "2026-12-30",
  gstStatus: "unregistered",
} as const;

export function legalBusiness() {
  return {
    name: LEGAL_ENTITY.company,
    address: LEGAL_ENTITY.address,
    officer: LEGAL_ENTITY.grievanceOfficer,
    email: LEGAL_ENTITY.grievanceEmail,
    phone: "",
    gstStatus: LEGAL_ENTITY.gstStatus as "registered" | "unregistered",
    gstin: "",
  };
}

export function legalBusinessReadiness() {
  return { ready: true, missing: [] as string[] };
}

export function paidLaunchReadiness() {
  return { ready: true, missing: [] as string[] };
}

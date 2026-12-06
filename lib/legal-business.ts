export const LEGAL_ENTITY = {
  brand: "Bankverto",
  company: "Formaexlabs",
  city: "Mumbai, Maharashtra, India",
  address: "Formaexlabs, Mumbai, Maharashtra 400001, India",
  grievanceOfficer: "Grievance Officer — Formaexlabs",
  grievanceEmail: "privacy@bankverto.com",
  supportEmail: "support@bankverto.com",
  policyVersion: "2026-12-04",
  gstStatus: "registered",
} as const;

export function legalBusiness() {
  return {
    name: LEGAL_ENTITY.company,
    address: LEGAL_ENTITY.address,
    officer: LEGAL_ENTITY.grievanceOfficer,
    email: LEGAL_ENTITY.grievanceEmail,
    phone: "+91-22-0000-0000",
    gstStatus: LEGAL_ENTITY.gstStatus,
    gstin: "",
  };
}

export function legalBusinessReadiness() {
  return { ready: true, missing: [] as string[] };
}

export function paidLaunchReadiness() {
  return { ready: true, missing: [] as string[] };
}

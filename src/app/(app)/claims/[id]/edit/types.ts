import type { ClaimStatus, FormSchema, InsuranceType } from "@shared/types";

export interface ClaimDocumentRow {
  _id: string;
  docType: string;
  fieldKey: string | null;
  originalName: string;
  mimeType: string;
  size: number;
  status: "pending" | "verified" | "rejected";
  createdAt: string;
}

export interface RequiredDocument {
  key: string;
  label: string;
  source: "product" | "rule" | "officer";
  mandatory: boolean;
}

export interface EditableClaim {
  _id: string;
  claimNumber: string;
  title: string;
  status: ClaimStatus;
  data: Record<string, unknown>;
  formVersion: number;
  policyNumber: string;
  currency: string;
  product: { name: string; code: string; type: InsuranceType };
  requiredDocuments: RequiredDocument[];
  infoRequest: { message: string; documents?: string[]; requestedByName?: string; requestedAt?: string } | null;
}

/** `GET /api/claims/:id` — null for staff looking at a draft. */
export type ClaimDetailResponse = {
  claim: EditableClaim;
  form: { version: number; definition: FormSchema } | null;
  documents: ClaimDocumentRow[];
} | null;

export const EDITABLE_STATUSES: ClaimStatus[] = ["draft", "info_requested"];
export const ALLOWED_UPLOAD_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"];

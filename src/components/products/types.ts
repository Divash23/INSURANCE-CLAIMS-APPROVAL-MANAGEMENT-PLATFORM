import type { ConditionGroup, InsuranceType } from "@shared/types";

export interface RequiredDocument {
  key: string;
  label: string;
  description: string;
  mandatory: boolean;
}

interface LinkedRef {
  _id: string;
  name: string;
  latestVersion: number;
}

export interface ProductRow {
  _id: string;
  name: string;
  code: string;
  type: InsuranceType;
  description: string;
  coverageLimit: number;
  deductible: number;
  claimWindowDays: number;
  eligibilityRules: ConditionGroup | null;
  requiredDocuments: RequiredDocument[];
  formId: LinkedRef | null;
  workflowId: LinkedRef | null;
  isActive: boolean;
}

export interface ProductOptions {
  forms: Array<LinkedRef & { insuranceType: InsuranceType }>;
  workflows: LinkedRef[];
}

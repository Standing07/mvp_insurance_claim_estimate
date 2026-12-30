export type ScenarioMode = 'understand' | 'before_care' | 'after_care';

export type EntryMode = 'vault' | 'guest';

export type PublicProgram =
  | 'group_insurance'
  | 'labor_insurance'
  | 'national_pension'
  | 'farmer_insurance';

export type DocumentRole = 'policy' | 'medical';

export interface UploadedDoc {
  id: string;
  name: string;
  role: DocumentRole;
  mimeType: string;
  sizeBytes: number;
  /** Raw base64 payload WITHOUT the `data:...;base64,` prefix */
  base64: string;
}

export interface ClaimInput {
  scenario: ScenarioMode;
  policyText: string;
  publicPrograms: PublicProgram[];
  treatmentText: string;
  estimatedOrActualExpense: number;
  hospitalizationDays: number;
  files: UploadedDoc[];
}

export interface PublicBenefitReminder {
  program: string;
  applicableHint: string;
}

export interface CoverageItem {
  itemName: string;
  status: 'covered' | 'check' | 'unlikely';
  estimatedLow?: number;
  estimatedHigh?: number;
  summary: string;
  clauseNote?: string;
}

export interface ClinicAlignmentItem {
  topic: string;
  detail: string;
}

export interface ClaimReport {
  scenario: ScenarioMode;
  hasFullPolicyDetails: boolean;
  missingInfoTip?: string;
  headline: string;
  estimateRange?: {
    low: number;
    high: number;
    note: string;
  };
  coverageItems: CoverageItem[];
  clinicAlignment: ClinicAlignmentItem[];
  requiredDocuments: string[];
  publicBenefitReminders: PublicBenefitReminder[];
  nextSteps: string[];
  providerUsed?: 'demo' | 'claude' | 'gemini';
}

export interface ProxyStatus {
  ready: boolean;
  provider: 'claude' | 'gemini' | 'none';
  model: string | null;
  dailyGlobalLimit: number;
  dailyIpLimit: number;
  remainingGlobal: number;
  remainingIp: number;
  storageMode: 'kv' | 'memory';
}

export interface DemoScenario {
  id: string;
  scenario: ScenarioMode;
  chipLabel: string;
  input: Omit<ClaimInput, 'files'>;
  report: ClaimReport;
}

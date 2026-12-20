export type Locale = "en" | "ar";
export type Theme = "light" | "dark";
export type ExplanationMode = "simple" | "detailed" | "technical";
export type UserRole = "user" | "admin";

export type RangeStatus = "below" | "within" | "above" | "unknown";

export type ReportStatus =
  | "queued"
  | "processing"
  | "needs_review"
  | "confirmed"
  | "failed";

export interface LabTestResult {
  id: string;
  reportId: string;
  rawName: string;
  normalizedName?: string | null;
  category?: string | null;
  resultRaw: string;
  numericValue?: number | null;
  textualValue?: string | null;
  unit?: string | null;
  unitCanonical?: string | null;
  rangeRaw?: string | null;
  rangeLow?: number | null;
  rangeHigh?: number | null;
  comparator?: "<" | "<=" | ">" | ">=" | null;
  reportFlag?: string | null;
  computedStatus: RangeStatus;
  extractionConfidence: number;
  needsReview: boolean;
  sourcePage: number;
  edited: boolean;
  createdAt: string;
}

export interface Report {
  id: string;
  userId: string | null;
  guestId: string | null;
  title: string;
  note: string | null;
  labName: string | null;
  collectedAt: string | null;
  reportedAt: string | null;
  pages: number;
  status: ReportStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ReportFile {
  id: string;
  reportId: string;
  filename: string;
  storedPath: string;
  kind: "image" | "pdf";
  page: number;
  width: number;
  height: number;
  sha256: string;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  reportId: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
}

export interface AssistantMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
}

export interface User {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  role: UserRole;
  locale: Locale;
  theme: Theme;
  explanationMode: ExplanationMode;
  createdAt: string;
}

export interface SessionPayload {
  uid: string;
  exp: number;
}

export interface ReportSummaryCounts {
  total: number;
  within: number;
  above: number;
  below: number;
  unknown: number;
  needsReview: number;
}

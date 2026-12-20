/**
 * Deterministic, conservative pre-AI redaction for OCR text.
 *
 * Lab reports often print patient-identifying information (name, date of
 * birth, MRN, phone, email, addresses, national IDs) in their header block.
 * That text is embedded in the OCR and would otherwise be transmitted to the
 * AI provider as part of the extraction request.
 *
 * Rules are deliberately narrow and line-based so that laboratory content
 * (test names, values, units, reference ranges, flags) is never touched:
 *   1. Lines that START with a known identifier label ("Patient Name: ...",
 *      "DOB: ...", Arabic equivalents) are dropped entirely. No test row
 *      begins with these labels.
 *   2. Standalone lines consisting ONLY of digits/grouping separators
 *      (>= 8 digits, no letters, no decimal point) are dropped — these are
 *      medical record / accession / phone / national-ID lines. A bare
 *      numeric line without a test name contributes nothing to extraction.
 *   3. Email addresses and phone-number-like digit runs found inline are
 *      masked (not dropped) so surrounding structure is preserved.
 *
 * Limitation (documented, not silent): a patient name printed WITHOUT a
 * label — e.g. "JOHN SMITH" alone on a line — cannot be removed
 * deterministically without a test-name whitelist, because a standalone
 * word line could also be a test/section header. Such text may still be
 * transmitted. The privacy wording reflects this.
 *
 * This is deterministic only — no LLM is used for redaction.
 */

const EN_LABEL_ALTERNATIVES = [
  "patient(?:'s)?(?: name)?",
  "full name",
  "first name",
  "last name",
  "surname",
  "mother(?:'s)? name",
  "dob",
  "d\\.o\\.b\\.?",
  "date of birth",
  "birth date",
  "birthday",
  "age",
  "sex",
  "gender",
  "mrn",
  "medical record(?:s)?(?: number| no\\.?| no| id)?",
  "patient(?: id| no\\.?| number)?",
  "id(?: number| no\\.?| no)?",
  "national id(?: number)?",
  "national code",
  "ssn",
  "social security(?: number)?",
  "phone(?: number)?",
  "telephone(?: number)?",
  "tel\\.",
  "mobile(?: number)?",
  "cell(?: phone| number)?",
  "contact",
  "email(?: address)?",
  "address",
  "postal code",
  "zip code",
  "accession(?: number| no\\.?| no| id)?",
  "order(?: number| no\\.?| no| id)?",
  "case(?: number| no\\.?| no| id)?",
  "chart(?: number| no\\.?| no)?",
  "file(?: number| no\\.?| no)?",
  "account(?: number| no\\.?| no)?",
  "hospital(?: number| no\\.?| no| id)?",
  "lab(?: id| number| no\\.?| no)?",
  "specimen(?: id| number| no\\.?| no)?",
  "sample(?: id| number| no\\.?| no)?",
  "visit(?: id| number| no\\.?| no)?",
  "requisition(?: number| no\\.?| no| id)?",
  "referring(?: physician| doctor)?",
  "provider",
  "physician",
  "doctor",
  "consultant",
  "insurance(?: id| number| no\\.?| no)?",
  "member(?: id| number| no\\.?| no)?",
  "fax(?: number)?",
];

const AR_LABEL_ALTERNATIVES = [
  "الاسم",
  "اسم",
  "اسم المريض",
  "الاسم الكامل",
  "اسم الكامل",
  "اسم المولود",
  "اسم الأم",
  "تاريخ الميلاد",
  "تاريخ الولادة",
  "العمر",
  "السن",
  "الجنس",
  "النوع",
  "الرقم الطبي",
  "رقم الملف",
  "ملف المريض",
  "رقم المريض",
  "رقم الهوية",
  "الرقم الوطني",
  "الهوية",
  "رقم الجوال",
  "رقم الهاتف",
  "الهاتف",
  "الجوال",
  "البريد",
  "البريد الإلكتروني",
  "الإيميل",
  "العنوان",
  "الرقم",
  "رقم الطلب",
  "رقم العينة",
  "رقم الحالة",
  "رقم الزيارة",
  "الطبيب",
  "الدكتور",
  "الطبيب المحيل",
  "الطبيب المعالج",
  "شركة التأمين",
  "التأمين",
  "الشركة",
];

const LABELED_IDENTIFIER_LINE_RE = new RegExp(
  String.raw`^\s*(?:${[...EN_LABEL_ALTERNATIVES, ...AR_LABEL_ALTERNATIVES].join("|")})\s*[:.#•\-–—]?\s*[\w@.+\- ,/()'’\u0600-\u06FF]{1,80}\s*$`,
  "i"
);

// Some scanners put several identifiers on one header row, separated by
// pipes (for example: Patient | Age | Date). Keep this separate from the
// strict single-label rule so ordinary lab rows remain untouched.
const COMBINED_IDENTIFIER_LINE_RE = /^\s*(?:patient|patient name|المريض|اسم المريض)\b.*(?:\||\bage\b|\bdate\b|العمر|التاريخ).*/i;

const BIDI_CONTROL_RE = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;

/** Standalone digit-only line with >= 8 digits and no decimal point. */
function isStandaloneNumericIdLine(line: string): boolean {
  if (!/^[\d\s(),+\-/–]{8,40}$/.test(line)) return false;
  if (line.includes(".")) return false;
  if (/[a-zA-Z\u0600-\u06FF]/.test(line)) return false;
  return (line.match(/\d/g)?.length ?? 0) >= 8;
}

const EMAIL_RE = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const PHONE_RUN_RE = /(?<![\d.×x])(?:\+?\d[\s-]?){9,15}(?![\d.])/g;
const PHONE_PAREN_RE = /\b(?:\+?\d{1,3}[\s-]?)?\(\d{2,4}\)[\s-]?\d{2,4}[\s-]?\d{3,4}\b/g;

function maskInline(line: string): string {
  return line.replace(EMAIL_RE, "<EMAIL>").replace(PHONE_RUN_RE, "<PHONE>").replace(PHONE_PAREN_RE, "<PHONE>");
}

/** Redact obvious patient identifiers from OCR text before it is sent to the AI provider. */
export function redactOcrForAi(ocrText: string): string {
  return ocrText
    .replace(BIDI_CONTROL_RE, "")
    .split("\n")
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return line;
      if (LABELED_IDENTIFIER_LINE_RE.test(trimmed) || COMBINED_IDENTIFIER_LINE_RE.test(trimmed)) return "";
      if (isStandaloneNumericIdLine(trimmed)) return "";
      return maskInline(line);
    })
    .join("\n");
}

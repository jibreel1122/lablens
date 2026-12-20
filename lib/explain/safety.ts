import type { Locale } from "../types";

/**
 * Medical safety engine.
 *
 * Escalation keywords for serious symptoms. When matched, the app must steer
 * the user toward urgent real-world care and stop routine interpretation.
 * These are generic symptom words, not lab-value thresholds: we never invent
 * an emergency threshold from laboratory values.
 */
const ESCALATION = {
  en: [
    "chest pain",
    "chest tightness",
    "difficulty breathing",
    "trouble breathing",
    "can't breathe",
    "cannot breathe",
    "shortness of breath",
    "severe breathlessness",
    "fainting",
    "passed out",
    "loss of consciousness",
    "unconscious",
    "stroke",
    "face drooping",
    "slurred speech",
    "weakness on one side",
    "one-sided weakness",
    "severe bleeding",
    "heavy bleeding",
    "uncontrolled bleeding",
    "vomiting blood",
    "blood in vomit",
    "severe allergic reaction",
    "anaphylaxis",
    "throat swelling",
    "suicidal",
    "suicide",
    "kill myself",
    "self-harm",
    "hurt myself",
    "severe abdominal pain",
    "crushing pain",
  ],
  ar: [
    "ألم في الصدر",
    "ضيق الصدر",
    "صعوبة في التنفس",
    "لا أستطيع التنفس",
    "ضيق تنفس",
    "توقف عن التنفس",
    "إغماء",
    "فقدان الوعي",
    "سكتة",
    "شلل",
    "ثقل في الكلام",
    "نزيف شديد",
    "نزيف حاد",
    "قيء دم",
    "دم في القيء",
    "حساسية شديدة",
    "تورم الحلق",
    "انتحار",
    "أفكار انتحارية",
    "إيذاء النفس",
    "أؤذي نفسي",
    "ألم بطن شديد",
    "ألم خانق",
  ],
} as const;

/** Check user text for escalation-worthy symptoms. */
export function detectEscalation(text: string, locale: Locale): boolean {
  const lower = text.toLowerCase();
  const list = locale === "ar" ? ESCALATION.ar : ESCALATION.en;
  return list.some((kw) => lower.includes(kw));
}

export function escalationMessage(locale: Locale): string {
  return locale === "ar"
    ? "⚠️ ذكرت أعراضاً قد تكون طارئة. من فضلك لا تعتمد على أي تفسير مخبري الآن — اطلب الرعاية الطبية الفورية: اتصل بالطوارئ أو اذهب لأقرب مستشفى. هذه الأداة تعليمية وليست بديلاً عن الرعاية الطارئة."
    : "⚠️ You mentioned symptoms that may be urgent. Please do not rely on any lab interpretation right now — seek immediate medical care: call your local emergency number or go to the nearest emergency department. This tool is educational and not a substitute for emergency care.";
}

export const DISCLAIMER_EN = "Educational explanation only — not a medical diagnosis.";
export const DISCLAIMER_AR = "شرح تعليمي فقط — ليس تشخيصاً طبياً.";

export function disclaimer(locale: Locale): string {
  return locale === "ar" ? DISCLAIMER_AR : DISCLAIMER_EN;
}

/** Persistent short disclaimer shown across the product. */
export function isEmergencyKeyword(kw: string): boolean {
  const en = ESCALATION.en as readonly string[];
  const ar = ESCALATION.ar as readonly string[];
  return en.includes(kw.toLowerCase()) || ar.includes(kw.toLowerCase());
}

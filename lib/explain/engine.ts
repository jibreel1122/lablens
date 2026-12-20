import { analyteById, categoryLabel, type AnalyteKnowledge } from "../knowledge/analytes";
import { normalizeAnalyteName } from "../extract/aliases";
import type { ExplanationMode, LabTestResult, Locale } from "../types";
import { t } from "../i18n";

export interface TestCardContent {
  test: LabTestResult;
  knowledge: AnalyteKnowledge | null;
  displayName: string;
  printedAs: string;
  whatIs: string;
  yourResult: string;
  refRange: string;
  statusSentence: string;
  statusLabel: string;
  traffic: "green" | "yellow" | "red" | "gray";
  icon: string;
  meaningForYou: string;
  nextSteps: string[];
  affects: string[];
  relatedPresent: Array<{ name: string; test: LabTestResult }>;
  relatedMissing: string[];
  relatedUsefulLine: string;
  questions: string[];
  unitNote: string | null;
}

function statusSentence(test: LabTestResult, locale: Locale): { label: string; sentence: string; traffic: "green" | "yellow" | "red" | "gray"; icon: string } {
  const isAr = locale === "ar";
  switch (test.computedStatus) {
    case "below":
      return {
        label: isAr ? "أقل من النطاق" : "Below range",
        sentence: isAr
          ? "هذه القيمة أقل من النطاق المرجعي المطبوع. تحتاج مراجعة، لكنها لا تثبت وجود خطر أو تشخيص بمفردها."
          : "This value is below the printed reference range. It needs review, but by itself it does not prove danger or a diagnosis.",
        traffic: "yellow",
        icon: "🟠",
      };
    case "above":
      return {
        label: isAr ? "أعلى من النطاق" : "Above range",
        sentence: isAr
          ? "هذه القيمة أعلى من النطاق المرجعي المطبوع. تحتاج مراجعة، لكنها لا تثبت وجود خطر أو تشخيص بمفردها."
          : "This value is above the printed reference range. It needs review, but by itself it does not prove danger or a diagnosis.",
        traffic: "yellow",
        icon: "🟠",
      };
    case "within":
      return {
        label: isAr ? "ضمن الطبيعي" : "Normal",
        sentence: isAr
          ? "هذه القيمة ضمن النطاق المرجعي المطبوع. هذا مطمئن لهذا القياس، لكنه لا يستبعد كل المشكلات الصحية."
          : "This value is within the printed reference range. That is reassuring for this measurement, but it does not rule out every health problem.",
        traffic: "green",
        icon: "🟢",
      };
    default:
      return {
        label: isAr ? "لا يوجد نطاق للمقارنة" : "No reference range",
        sentence: isAr
          ? "لم يُطبع نطاق مرجعي لهذا الفحص في تقريرك، لذا لا يمكن القول إن القيمة طبيعية أم لا. القيمة معروضة كما طبعها المختبر."
          : "No reference range was printed on your report for this test, so we can't say if it's normal or not. The value is shown exactly as the lab printed it.",
        traffic: "gray",
        icon: "⚪",
      };
  }
}

function analyteIdFor(test: LabTestResult): string | null {
  return normalizeAnalyteName(test.normalizedName ?? test.rawName)?.id ?? normalizeAnalyteName(test.rawName)?.id ?? null;
}

export function buildTestCard(
  test: LabTestResult,
  mode: ExplanationMode,
  locale: Locale,
  allTests: LabTestResult[] = []
): TestCardContent {
  const isAr = locale === "ar";
  const analyteId = analyteIdFor(test);
  const knowledge = analyteId ? analyteById(analyteId) : undefined;
  const k = knowledge ?? null;
  const displayName = k ? (isAr ? k.nameAr : k.nameEn) : test.normalizedName ?? test.rawName;
  const printedAs = displayName.toLowerCase() === test.rawName.toLowerCase()
    ? ""
    : isAr
      ? `مطبوع في التقرير: ${test.rawName}`
      : `Printed on the report: ${test.rawName}`;

  const whatIs = k
    ? mode === "simple"
      ? (isAr ? k.simpleAr : k.simpleEn)
      : (isAr ? k.definitionAr : k.definitionEn)
    : isAr
      ? `لا توجد معلومات إضافية محفوظة عن "${test.rawName}" في قاعدة المعرفة لدينا. اسأل طبيبك عن معناه.`
      : `No saved background information exists for "${test.rawName}" in our knowledge base. Ask your clinician what it means.`;

  const refRange = test.rangeRaw
    ? test.rangeRaw
    : isAr
      ? "لم يُطبع نطاق مرجعي في التقرير"
      : "No reference range printed on the report";

  const { label, sentence, traffic, icon } = statusSentence(test, locale);

  const relatedPresent: Array<{ name: string; test: LabTestResult }> = [];
  const relatedMissing: string[] = [];
  if (k) {
    const presentIds = new Set(allTests.map(analyteIdFor).filter((id): id is string => Boolean(id)));
    for (const rel of k.related) {
      const relK = analyteById(rel);
      if (!relK) continue;
      const foundTest = allTests.find((x) => analyteIdFor(x) === rel);
      if (foundTest) {
        relatedPresent.push({ name: isAr ? relK.nameAr : relK.nameEn, test: foundTest });
      } else if (!presentIds.has(rel)) {
        relatedMissing.push(isAr ? relK.nameAr : relK.nameEn);
      }
    }
  }

  const affects = k
    ? (isAr ? k.affectsAr : k.affectsEn)
    : isAr
      ? ["عوامل تتعلق بنمط حياتك وأدويتك وحالتك الصحية — ناقشها مع طبيبك."]
      : ["Lifestyle, medication and health factors — discuss these with your clinician."];

  const questions = k
    ? (isAr ? k.questionsAr : k.questionsEn)
    : isAr
      ? [`ما معنى "${test.rawName}" في هذه النتيجة؟`, "هل أحتاج إلى إعادة هذا الفحص؟"]
      : [`What does "${test.rawName}" mean in this context?`, "Do I need to repeat this test?"];

  // Plain-language "meaning for you" and next steps (simple mode)
  const meaningForYou = mode === "simple" ? buildMeaningForYou(test, k, isAr) : "";
  const nextSteps = mode === "simple" ? buildNextSteps(test, k, isAr) : [];

  return {
    test,
    knowledge: k,
    displayName,
    printedAs,
    whatIs,
    yourResult: test.resultRaw,
    refRange,
    statusSentence: sentence,
    statusLabel: label,
    traffic,
    icon,
    meaningForYou,
    nextSteps,
    affects,
    relatedPresent,
    relatedMissing: relatedMissing.slice(0, 4),
    relatedUsefulLine: t(locale, "report.card.useful").replace(
      "{names}",
      relatedMissing.slice(0, 4).join(isAr ? "، " : ", ")
    ),
    questions,
    unitNote:
      test.unitCanonical && !test.rangeRaw
        ? isAr
          ? `وحدة القياس: ${test.unit ?? "—"}`
          : `Unit: ${test.unit ?? "—"}`
        : null,
  };
}

function buildMeaningForYou(test: LabTestResult, k: AnalyteKnowledge | null, isAr: boolean): string {
  const name = isAr && k ? k.nameAr : k?.nameEn ?? test.rawName;
  const status = test.computedStatus;

  if (status === "within") {
    return isAr
      ? `${name} ضمن النطاق المطبوع؛ لا تظهر من هذه القيمة وحدها إشارة خطر.`
      : `${name} is within the printed range; this value alone does not show a danger signal.`;
  }

  if (status === "below") {
    return isAr
      ? `${name} أقل من النطاق المطبوع. هذه إشارة للمراجعة وليست تشخيصاً أو دليلاً كافياً على الخطر بمفردها.`
      : `${name} is below the printed range. This is a review signal, not a diagnosis or proof of danger by itself.`;
  }

  if (status === "above") {
    return isAr
      ? `${name} أعلى من النطاق المطبوع. هذه إشارة للمراجعة وليست تشخيصاً أو دليلاً كافياً على الخطر بمفردها.`
      : `${name} is above the printed range. This is a review signal, not a diagnosis or proof of danger by itself.`;
  }

  return isAr
    ? `لا يوجد نطاق مرجعي لهذا الفحص في تقريرك، لذا لا يمكن القول إن القيمة طبيعية أم لا.`
    : `No reference range on your report for this test, so we can't say if it's normal or not.`;
}

function buildNextSteps(test: LabTestResult, k: AnalyteKnowledge | null, isAr: boolean): string[] {
  const status = test.computedStatus;
  const name = isAr && k ? k.nameAr : k?.nameEn ?? test.rawName;

  if (status === "within") {
    return isAr
      ? [`اتبع موعد المتابعة الذي أوصى به طبيبك`, `راجع طبيباً إذا كانت لديك أعراض رغم النتيجة`]
      : [`Follow the testing schedule advised by your clinician`, `Seek medical advice if you have symptoms despite this result`];
  }

  if (status === "below") {
    return isAr
      ? [`ناقش انخفاض ${name} مع طبيبك والسياق الكامل للتقرير`, `اطلب رعاية عاجلة عند ألم الصدر أو صعوبة التنفس أو الإغماء أو النزيف الشديد`]
      : [`Review the low ${name} with your clinician and the full report context`, `Seek urgent care for chest pain, trouble breathing, fainting, or severe bleeding`];
  }

  if (status === "above") {
    return isAr
      ? [`ناقش ارتفاع ${name} مع طبيبك والسياق الكامل للتقرير`, `اطلب رعاية عاجلة عند ألم الصدر أو صعوبة التنفس أو الإغماء أو النزيف الشديد`]
      : [`Review the high ${name} with your clinician and the full report context`, `Seek urgent care for chest pain, trouble breathing, fainting, or severe bleeding`];
  }

  return isAr
    ? [`اسأل طبيبك عن معنى هذه النتيجة في حالتك`]
    : [`Ask your doctor what this result means for you`];
}

const CATEGORY_ORDER = [
  "cbc",
  "iron",
  "metabolic",
  "diabetes",
  "kidney",
  "liver",
  "lipids",
  "thyroid",
  "vitamins",
  "inflammation",
  "urine",
  "other",
];

export interface SummarySection {
  category: string;
  label: string;
  tests: LabTestResult[];
  outside: number;
  line: string;
}

export interface ReportExplanation {
  sections: SummarySection[];
  overallLine: string;
  notes: string[];
}

export function buildReportExplanation(tests: LabTestResult[], locale: Locale): ReportExplanation {
  const isAr = locale === "ar";
  const byCat = new Map<string, LabTestResult[]>();
  for (const test of tests) {
    const cat = test.category ?? "other";
    if (!byCat.has(cat)) byCat.set(cat, []);
    byCat.get(cat)!.push(test);
  }
  const sections: SummarySection[] = [];
  for (const cat of CATEGORY_ORDER) {
    const group = byCat.get(cat);
    if (!group || !group.length) continue;
    const outside = group.filter((x) => x.computedStatus === "above" || x.computedStatus === "below").length;
    const names = group
      .map((x) => (isAr ? arabicNameFor(x) : displayNameFor(x)))
      .join(isAr ? "، " : ", ");
    const line = isAr
      ? `${categoryLabel(cat, "ar")}: ${names}. ${outside ? `${outside} من ${group.length} نتائج خارج النطاق المطبوع.` : "جميع النتائج ضمن النطاق المطبوع."}`
      : `${categoryLabel(cat, "en")}: ${names}. ${outside ? `${outside} of ${group.length} results fall outside the printed range.` : "All results are within the printed range."}`;
    sections.push({ category: cat, label: categoryLabel(cat, locale), tests: group, outside, line });
  }
  const totalOutside = sections.reduce((a, s) => a + s.outside, 0);
  const overallLine = isAr
    ? totalOutside === 0
      ? "جميع النتائج ضمن النطاقات المرجعية المطبوعة في هذا التقرير. لا يزال ينبغي مناقشة النتائج مع طبيبك في سياق أعراضك وتاريخك."
      : `${totalOutside} نتيجة خارج النطاقات المرجعية المطبوعة في هذا التقرير. تُفسَّر هذه النتائج عادة معاً — تحدث مع طبيبك حول الصورة الكاملة.`
    : totalOutside === 0
      ? "All results are within the reference ranges printed on this report. Results should still be discussed with your clinician in the context of your symptoms and history."
      : `${totalOutside} result${totalOutside > 1 ? "s" : ""} ${totalOutside > 1 ? "are" : "is"} outside the reference ranges printed on this report. These results are usually interpreted together — talk to your clinician about the full picture.`;
  const notes: string[] = [
    isAr
      ? "تختلف النطاقات المرجعية بين المختبرات، وتستخدم هنا النطاقات المطبوعة في تقريرك."
      : "Reference ranges vary between laboratories; the ranges printed on your own report are used here.",
    isAr
      ? "هذه شروحات تعليمية وليست تشخيصاً طبياً."
      : "These are educational explanations, not a medical diagnosis.",
  ];
  return { sections, overallLine, notes };
}

function displayNameFor(t: LabTestResult): string {
  const id = analyteIdFor(t);
  return (id ? analyteById(id)?.nameEn : null) ?? t.normalizedName ?? t.rawName;
}

function arabicNameFor(t: LabTestResult): string {
  const id = analyteIdFor(t);
  if (id) {
    const k = analyteById(id);
    if (k) return k.nameAr;
  }
  if (/[\u0600-\u06FF]/.test(t.rawName)) return t.rawName;
  return t.rawName;
}

/** Collect clinician questions from out-of-range tests (max 6). */
export function collectClinicianQuestions(tests: LabTestResult[], locale: Locale): string[] {
  const out: string[] = [];
  for (const test of tests) {
    if (test.computedStatus !== "above" && test.computedStatus !== "below") continue;
    const id = analyteIdFor(test);
    const k = id ? analyteById(id) : undefined;
    if (!k) {
      out.push(
        locale === "ar"
          ? `ما معنى نتيجة "${test.rawName}" خارج النطاق المطبوع؟`
          : `What does the out-of-range "${test.rawName}" result mean in my case?`
      );
      continue;
    }
    for (const q of locale === "ar" ? k.questionsAr : k.questionsEn) {
      if (!out.includes(q)) out.push(q);
    }
  }
  return out.slice(0, 6);
}

export function explanationModeLabel(mode: ExplanationMode, locale: Locale): string {
  return t(locale, mode === "simple" ? "mode.simple" : mode === "detailed" ? "mode.detailed" : "mode.technical");
}

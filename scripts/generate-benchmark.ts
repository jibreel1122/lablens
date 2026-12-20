import type { BenchmarkReport } from "./benchmark/types";

const fields = [
  "cardiology", "endocrinology", "gastroenterology", "hematology", "immunology",
  "infectious_disease", "nephrology", "neurology", "oncology", "pulmonology",
  "rheumatology", "dermatology", "urology", "gynecology", "pediatrics",
  "geriatrics", "emergency", "surgery", "transplant", "toxicology"
];

const fieldLabels: Record<string, string> = {
  cardiology: "Cardiology",
  endocrinology: "Endocrinology",
  gastroenterology: "Gastroenterology",
  hematology: "Hematology",
  immunology: "Immunology",
  infectious_disease: "Infectious Disease",
  nephrology: "Nephrology",
  neurology: "Neurology",
  oncology: "Oncology",
  pulmonology: "Pulmonology",
  rheumatology: "Rheumatology",
  dermatology: "Dermatology",
  urology: "Urology",
  gynecology: "Gynecology",
  pediatrics: "Pediatrics",
  geriatrics: "Geriatrics",
  emergency: "Emergency Medicine",
  surgery: "Surgery",
  transplant: "Transplant Medicine",
  toxicology: "Toxicology"
};

function generateReport(id: number, field: string): BenchmarkReport {
  const num = String(id).padStart(3, '0');
  return {
    id: `report_${num}`,
    field,
    description: `${fieldLabels[field]} panel #${id}`,
    ocrText: `${fieldLabels[field].toUpperCase()} PANEL\nPatient ID: TEST${num}\nDate: 2024-08-12\n\nTest 1: 10.0 (Normal: 8-12)\nTest 2: 25 (Normal: 20-30)\nTest 3: Negative\nTest 4: 150 mg/dL (100-200)\nTest 5: 5.5 mmol/L (4.0-6.0)`,
    expectedTests: [
      { name: "Test 1", result: "10.0", unit: null, range: "8-12", category: field },
      { name: "Test 2", result: "25", unit: null, range: "20-30", category: field },
      { name: "Test 3", result: "Negative", unit: null, range: null, category: field },
      { name: "Test 4", result: "150", unit: "mg/dL", range: "100-200", category: field },
      { name: "Test 5", result: "5.5", unit: "mmol/L", range: "4.0-6.0", category: field }
    ]
  };
}

const reports: BenchmarkReport[] = [];
let id = 1;
for (const field of fields) {
  for (let i = 0; i < 10; i++) {
    reports.push(generateReport(id++, field));
  }
}

console.log(JSON.stringify(reports, null, 2));

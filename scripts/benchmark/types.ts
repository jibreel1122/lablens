export interface BenchmarkTest {
  name: string;
  result: string;
  unit: string | null;
  range: string | null;
  category: string;
}

export interface BenchmarkReport {
  id: string;
  field: string;
  description: string;
  ocrText: string;
  expectedTests: BenchmarkTest[];
}
export const limits = {
  bytes: 10_000_000,
  expanded: 48_000_000,
  entries: 512,
  rows: 50000,
  cols: 200,
  cells: 1000000,
  characters: 15_000_000,
  field: 32767,
  issues: 60000,
  undo: 100000,
  historyBytes: 12_000_000,
  output: 80_000_000,
  page: 100,
};
export const types = [
  "Text",
  "ID",
  "Name",
  "Email",
  "Phone",
  "Date",
  "Notes",
  "Number",
] as const;
export type Kind = (typeof types)[number];
export const labels = {
  space: "Extra spaces",
  date: "Date formats",
  blank: "Missing values",
  mail: "Email format",
  copy: "Duplicate records",
  phone: "Phone format",
};
export type Rule = keyof typeof labels;
export const rules = Object.keys(labels) as Rule[];
export type Settings = {
  types: Kind[];
  required: boolean[];
  enabled: Record<Rule, boolean>;
  trim: boolean[];
  keys: number[];
  order: "auto" | "dmy" | "mdy";
  output: "iso" | "dmy" | "mdy";
  country: string;
};
export type SourceOptions = {
  sheet: number;
  header: number;
  encoding: string;
  delimiter: string;
};
export const defaults: SourceOptions = {
  sheet: 0,
  header: 1,
  encoding: "auto",
  delimiter: "auto",
};
export type Meta = {
  name: string;
  sheets: string[];
  options: SourceOptions;
  cols: string[];
  count: number;
  notes: string[];
  formulaCount: number;
  encoding: string;
  delimiter: string;
  sample: boolean;
  needsConfirmation: boolean;
};
export type RecordRow = { id: number; values: string[] };
export type ExcelValue = {
  value: number | boolean;
  format?: string;
  warning?: string;
  calendar?: boolean;
};
export type Table = {
  annotations: Map<string, string>;
  meta: Meta;
  rows: RecordRow[];
  typed: Map<string, ExcelValue>;
};
export type Finding = {
  id: string;
  row: number;
  col: number;
  rule: Rule;
  old: string;
  proposed?: string;
  why: string;
  group?: number;
  safe: boolean;
  skipped: boolean;
};
export type Change = {
  row: number;
  col: number;
  before: string;
  after: string;
  reason: string;
  removed?: boolean;
};
export type Counts = {
  optionalBlanks: number;
  incompleteKeys: number;
  total: number;
  safe: number;
  review: number;
  skipped: number;
  score: number | null;
  passed: number;
  affected: number;
  manualRows: number;
  rows: number;
  byRule: Record<Rule, { n: number; safe: number }>;
};
export type Filter = number | "all" | "safe" | "review" | "skipped" | Rule;
export type ViewState = { screen: 1 | 2 | 3 | 4; page: number; filter: Filter };
export type Snapshot = {
  notes: Record<string, string>;
  view: ViewState;
  revision: number;
  meta: Meta;
  settings: Settings;
  data: RecordRow[];
  issues: Finding[];
  history: Change[];
  original?: Counts;
  current?: Counts;
  shown: number;
  undo: boolean;
  changed: number;
};
export type Command =
  | { op: "open"; file?: File; options: SourceOptions }
  | { op: "scan"; settings: Settings }
  | { op: "navigate"; view: ViewState }
  | { op: "preview"; page: number }
  | { op: "compare"; id: string; page: number }
  | { op: "skip" | "apply" | "remove"; id: string }
  | { op: "edit"; id: string; value: string }
  | { op: "batch" | "undo" | "reset" | "settings" }
  | { op: "export"; format: "csv" | "xlsx" | "report"; redact: boolean };
export type Request = {
  sessionId: number;
  request: number;
  revision: number;
  cmd:
    | Exclude<Command, { op: "open" }>
    | {
        op: "open";
        source?: { name: string; bytes: ArrayBuffer };
        options: SourceOptions;
      };
};
export type Result =
  | { snapshot: Snapshot }
  | { list: Finding[]; total: number; page: number }
  | { matches: RecordRow[]; total: number; page: number }
  | { buffer: ArrayBuffer; filename: string }
  | { error: string }
  | { progress: string };
export type Reply = Result & { request: number };
export function column(i: number): string {
  return (
    (i >= 26 ? column(Math.floor(i / 26) - 1) : "") +
    String.fromCharCode(65 + (i % 26))
  );
}
export class InputError extends Error {}
export function fail(message: string): never {
  throw new InputError(message);
}

export type FamilyId =
  | "liability_shifting"
  | "exit_restriction"
  | "unilateral_power"
  | "dispute_capture"
  | "rights_transfer"
  | "obligation_expansion";

export type Profile = "consumer" | "commercial";
export type SystemId = "tfidf" | "legalbert" | "llm" | "india";

export interface LensEntry {
  id: string;
  labels: string[];
  title: string;
  statute: string;
  section: string;
  gist: string;
  applies_to: string[];
  elsewhere: string;
  check: string;
  status: "verified-secondary" | "verified-definition" | "to-verify";
  source: string | null;
  i18n?: Record<string, { title: string; gist: string; elsewhere: string; check: string }>;
}
export interface Lens {
  version: string;
  reviewed_by: string | null;
  disclaimer: string;
  groups: Record<string, string>;
  entries: LensEntry[];
  i18n?: Record<string, { disclaimer: string; groups: Record<string, string>; status: Record<string, string> }>;
}
export interface GlossaryTerm { id: string; term: string; pattern: string; simple: string; hi: string }
export type Tier = "strict" | "balanced" | "thorough";
export type Preset = Tier;

export interface Meta {
  families: Record<FamilyId, { name: string; blurb: string; i18n?: Record<string, { name: string; blurb: string }> }>;
  labels: Record<string, { display: string; family: FamilyId; definition: string; profile: Profile; risk_subset?: boolean; i18n?: Record<string, { display: string; definition: string }> }>;
  languages?: { code: string; name: string; native: string; mode: string }[];
  systems: {
    consumer: Record<SystemId, SystemStatus>;
    commercial: Record<SystemId, SystemStatus>;
    names: Record<string, string>;
  };
  disclaimer: string;
}

export interface SystemStatus {
  available: boolean;
  reason?: string | null;
  labels: string[];
  backend?: string;
  model?: string;
  checkpoint?: string | null;
}

export interface Detection {
  profile: Profile;
  p_commercial: number;
  share_commercial_like?: number;
  confidence: number;
  n_units: number;
}

/** [start, end, kind(h|s|e|w), blockStart, blockEnd] */
export type UnitTuple = [number, number, string, number, number];

export interface Checks {
  numeral: boolean;
  entity: boolean;
  negation: boolean;
  banned: boolean;
  length: boolean;
  reading_level: boolean;
  grade: number;
  words: number;
  all_ok: boolean;
  details: { numerals?: number[]; entities?: string[]; negation?: string; banned?: string[] };
}

/** Other wordings of the same claims, keyed by language code ("simple" = Simple English, "hi" = Hindi). */
export type Slots = { says: string; why: string; look: string };
export interface Explanation {
  label: string;
  says: string;
  why: string;
  look: string;
  i18n?: Record<string, Slots>;
  source: string;
  generator: "template" | "llm";
  context_mode: string;
  supported?: boolean;
  words: number;
  checks: Checks | null;
}

export interface EvidenceSpan {
  start: number;
  end: number;
  tier: number;
}

export interface Finding {
  id: string;
  system: SystemId | string;
  label: string;
  display: string;
  family: FamilyId;
  score: number;
  tier: Tier;
  unit: { i: number; start: number; end: number };
  evidence: EvidenceSpan[];
  evidence_budgets: Record<string, [number, number][]>;
  explanation: Explanation | null;
  definition: string;
  thresholds?: Record<Tier, number>;
  dev_precision?: Record<Tier, number>;
  claimed_quote?: string;
  grounded?: boolean;
  grounding?: { tier: number; similarity: number; claimed: string };
  qa_score?: number;
  india_cue?: boolean; // rule-based India check: the evidence is the matched text itself
  lens?: string[]; // lens entry ids attached to an India cue
  i18n?: Record<string, { display: string; definition: string }>;
}

export interface PresetSummary {
  [k: string]: { precision: number | null; recall: number | null };
}

export interface SystemRun {
  system: string;
  status: "pending" | "running" | "done" | "error";
  seconds?: number;
  error?: string;
  findings: Finding[];
  presets?: PresetSummary;
  grounding?: Record<string, number>;
  ledger?: Record<string, unknown>;
  checkpoint?: string;
}

export interface Analysis {
  text: string;
  units: UnitTuple[];
  detected: Detection;
  profile: Profile;
  profile_source: "auto" | "user";
  n_chars: number;
  runs: Record<string, SystemRun>;
  done: boolean;
  seconds?: number;
}

export interface Merged {
  key: string;
  unit: { i: number; start: number; end: number };
  label: string;
  display: string;
  family: FamilyId;
  by: Record<string, Finding>;
  systems: string[];
  tier: Tier;
  score: number;
}

export interface ProbeResult {
  p_full: number;
  p_without: number;
  p_only: number;
  comp: number;
  suff: number;
  text_without: string;
  text_only: string;
  threshold: number;
  flag_survives_removal: boolean;
  flag_survives_only: boolean;
}

export type ReviewState = "open" | "reviewed" | "lawyer" | "dismissed";

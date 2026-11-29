import { describe, expect, it } from "vitest";

import type { Finding, GlossaryTerm, ProbeResult } from "@/lib/api";
import {
  applyState,
  glossaryMeaning,
  interpretProbe,
  mergeFindings,
  probeSystem,
  relativeEvidence,
  reviewCounts,
  shortcutAction,
  splitGlossary,
  stepSelection,
  toggleState,
  visibleItems,
} from "@/lib/review";

function finding(over: Partial<Finding>): Finding {
  return {
    id: "tfidf|0|Unilateral termination|0",
    system: "tfidf",
    label: "Unilateral termination",
    display: "Unilateral termination",
    family: "exit_restriction",
    score: 0.9,
    tier: "strict",
    unit: { i: 0, start: 100, end: 180 },
    evidence: [{ start: 110, end: 150, tier: 1 }],
    explanation: null,
    definition: "",
    ...over,
  };
}

const TERMS: GlossaryTerm[] = [
  {
    id: "lol",
    term: "limitation of liability",
    pattern: "limitations? of liability|limit(?:s|ed|ing)? (?:its |our |their )?liability",
    simple: "A clause that caps what a side pays.",
    hi: "वह शर्त जो भुगतान सीमित करती है।",
  },
  {
    id: "fm",
    term: "force majeure",
    pattern: "force majeure",
    simple: "Events nobody controls.",
    hi: "ऐसी घटनाएँ जिन पर किसी का बस नहीं।",
  },
  {
    id: "ind",
    term: "indemnify",
    pattern: "(indemnif(y|ies)|hold harmless)",
    simple: "Pay back the other side's losses.",
    hi: "दूसरे पक्ष का नुकसान भरना।",
  },
];

describe("review states", () => {
  it("pressing the same state twice undoes it, and a different state replaces it", () => {
    expect(toggleState(undefined, "reviewed")).toBe("reviewed");
    expect(toggleState("reviewed", "reviewed")).toBeUndefined();
    expect(toggleState("reviewed", "lawyer")).toBe("lawyer");
  });

  it("applyState never changes the old object and drops an undone entry", () => {
    const a = applyState({}, "k1", "lawyer");
    expect(a).toEqual({ k1: "lawyer" });
    const b = applyState(a, "k1", "lawyer");
    expect(b).toEqual({});
    expect(a).toEqual({ k1: "lawyer" });
  });

  it("hides dismissed flags unless asked, and counts every state", () => {
    const items = mergeFindings([
      finding({}),
      finding({ id: "x", label: "Arbitration", unit: { i: 1, start: 200, end: 260 } }),
      finding({ id: "y", label: "Choice of law", unit: { i: 2, start: 300, end: 360 } }),
    ]);
    const [a, b, c] = items;
    const states = applyState(applyState({}, a!.key, "dismissed"), b!.key, "reviewed");
    expect(visibleItems(items, states, false).map((i) => i.key)).toEqual([b!.key, c!.key]);
    expect(visibleItems(items, states, true)).toHaveLength(3);
    expect(reviewCounts(items, states)).toEqual({ open: 1, reviewed: 1, lawyer: 0, dismissed: 1 });
  });
});

describe("keyboard shortcuts", () => {
  it("steps through the cards, stays inside the list and starts at the ends", () => {
    const keys = ["a", "b", "c"];
    expect(stepSelection(keys, null, 1)).toBe("a");
    expect(stepSelection(keys, null, -1)).toBe("c");
    expect(stepSelection(keys, "a", 1)).toBe("b");
    expect(stepSelection(keys, "c", 1)).toBe("c");
    expect(stepSelection(keys, "a", -1)).toBe("a");
    expect(stepSelection(keys, "gone", 1)).toBe("a");
    expect(stepSelection([], "a", 1)).toBeNull();
  });

  it("maps keys to actions", () => {
    const k = (key: string) => shortcutAction({ key, target: { tagName: "BODY" } });
    expect([k("j"), k("k"), k("r"), k("l"), k("d"), k("Escape")]).toEqual([
      "next",
      "previous",
      "reviewed",
      "lawyer",
      "dismissed",
      "clear",
    ]);
    expect(k("J")).toBe("next");
    expect(k("x")).toBeNull();
  });

  it("never steals keys from a text box or from browser shortcuts", () => {
    expect(shortcutAction({ key: "j", target: { tagName: "TEXTAREA" } })).toBeNull();
    expect(shortcutAction({ key: "r", target: { tagName: "INPUT" } })).toBeNull();
    expect(shortcutAction({ key: "d", target: { tagName: "SELECT" } })).toBeNull();
    expect(
      shortcutAction({ key: "d", target: { tagName: "DIV", isContentEditable: true } }),
    ).toBeNull();
    expect(shortcutAction({ key: "r", ctrlKey: true, target: { tagName: "BODY" } })).toBeNull();
    expect(shortcutAction({ key: "l", metaKey: true, target: { tagName: "BODY" } })).toBeNull();
    expect(shortcutAction({ key: "d", altKey: true })).toBeNull();
  });
});

describe("plain-word helper", () => {
  it("wraps the terms it knows and the pieces join back to exactly the quote", () => {
    const quote =
      "Our limitation of liability applies, and neither side is liable for force majeure events.";
    const parts = splitGlossary(quote, TERMS);
    expect(parts.map((p) => p.text).join("")).toBe(quote);
    expect(parts.filter((p) => p.term).map((p) => [p.text, p.term?.id])).toEqual([
      ["limitation of liability", "lol"],
      ["force majeure", "fm"],
    ]);
  });

  it("is case-insensitive, respects word boundaries and maps terms whose pattern has its own groups", () => {
    const parts = splitGlossary(
      "You INDEMNIFY us; we do not reindemnify. Also: Hold Harmless.",
      TERMS,
    );
    const hits = parts.filter((p) => p.term).map((p) => [p.text, p.term?.id]);
    expect(hits).toEqual([
      ["INDEMNIFY", "ind"],
      ["Hold Harmless", "ind"],
    ]);
  });

  it("leaves a quote alone when nothing matches, when there are no terms, or when a pattern is broken", () => {
    expect(splitGlossary("Pay Rs. 500 on time.", TERMS)).toEqual([
      { text: "Pay Rs. 500 on time." },
    ]);
    expect(splitGlossary("anything", [])).toEqual([{ text: "anything" }]);
    const broken: GlossaryTerm[] = [
      { id: "b", term: "b", pattern: "(unclosed", simple: "x", hi: "y" },
      ...TERMS,
    ];
    expect(splitGlossary("force majeure", broken).filter((p) => p.term)).toHaveLength(1);
  });

  it("gives Hindi readers the Hindi meaning and falls back to Simple English", () => {
    const t = TERMS[0]!;
    expect(glossaryMeaning(t, "हिन्दी")).toBe(t.hi);
    expect(glossaryMeaning(t, "English")).toBe(t.simple);
    expect(glossaryMeaning(t, "Simple English")).toBe(t.simple);
    expect(glossaryMeaning({ ...t, hi: "" }, "हिन्दी")).toBe(t.simple);
  });
});

describe("counterfactual probe", () => {
  it("prefers Legal-BERT on consumer terms, TF-IDF otherwise, and nothing for rule checks", () => {
    const both = mergeFindings([finding({}), finding({ system: "legalbert", id: "lb" })])[0]!;
    expect(probeSystem(both, "consumer")).toBe("legalbert");
    expect(probeSystem(both, "commercial")).toBe("tfidf");
    const onlyBert = mergeFindings([finding({ system: "legalbert", id: "lb" })])[0]!;
    expect(probeSystem(onlyBert, "commercial")).toBeNull();
    const rule = mergeFindings([finding({ system: "india", id: "r" })])[0]!;
    expect(probeSystem(rule, "consumer")).toBeNull();
  });

  it("turns the highlight into offsets inside the clause and drops anything outside it", () => {
    const f = finding({
      evidence: [
        { start: 110, end: 150, tier: 1 },
        { start: 50, end: 60, tier: 1 },
        { start: 170, end: 190, tier: 1 },
        { start: 120, end: 120, tier: 1 },
      ],
    });
    expect(relativeEvidence(f)).toEqual([[10, 50]]);
  });

  it("reads the three outcomes the research notes describe", () => {
    const r = (over: Partial<ProbeResult>): ProbeResult => ({
      p_full: 0.9,
      p_without: 0.2,
      p_only: 0.8,
      comp: 0.7,
      suff: 0.1,
      threshold: 0.5,
      flag_survives_removal: false,
      flag_survives_only: true,
      ...over,
    });
    expect(interpretProbe(r({}))).toEqual({ dependence: "depends", alone: "enough" });
    expect(interpretProbe(r({ comp: 0.05, suff: 0.6 }))).toEqual({
      dependence: "weak",
      alone: "context",
    });
    expect(interpretProbe(r({ comp: -0.3 }))).toEqual({ dependence: "against", alone: "enough" });
  });
});

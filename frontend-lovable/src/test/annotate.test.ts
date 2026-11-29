import { describe, expect, it } from "vitest";

import {
  countLabelled,
  firstUnlabelled,
  highlightParts,
  labelComplete,
  num,
  pct,
  studyKey,
  toggleLabel,
} from "@/lib/annotate";

describe("Indian-sample labelling", () => {
  it("toggles a category on and off and keeps the numbers sorted", () => {
    expect(toggleLabel(undefined, 3)).toEqual([3]);
    expect(toggleLabel([3], 1)).toEqual([1, 3]);
    expect(toggleLabel([1, 3], 3)).toEqual([1]);
    expect(toggleLabel([1], 1)).toEqual([]);
  });

  it("starts at the first unit with no decision; an empty list counts as a decision (fair)", () => {
    const units = [0, 1, 2, 3].map((i) => ({ i, start: i * 10, end: i * 10 + 9 }));
    expect(firstUnlabelled(units, { "0": [], "1": [2] })).toBe(2);
    expect(firstUnlabelled(units, { "0": [], "1": [], "2": [], "3": [] })).toBe(0);
    expect(countLabelled(units, { "0": [], "2": [5] })).toBe(2);
  });
});

describe("faithfulness study form", () => {
  const base = { span_validity: true, span_relevance: 2, usefulness: 4 };

  it("is complete for a faithful explanation without any claim", () => {
    expect(labelComplete({ ...base, faithfulness: "faithful" })).toBe(true);
  });

  it("needs the first unsupported claim and an error category unless faithful", () => {
    expect(labelComplete({ ...base, faithfulness: "partial" })).toBe(false);
    expect(
      labelComplete({
        ...base,
        faithfulness: "partial",
        first_unsupported_claim: "  ",
        error_category: "other",
      }),
    ).toBe(false);
    expect(
      labelComplete({ ...base, faithfulness: "partial", first_unsupported_claim: "pays $500" }),
    ).toBe(false);
    expect(
      labelComplete({
        ...base,
        faithfulness: "unsupported",
        first_unsupported_claim: "pays $500",
        error_category: "invented_detail",
      }),
    ).toBe(true);
  });

  it("accepts false and 0 as real answers, but not a missing one", () => {
    expect(
      labelComplete({
        span_validity: false,
        span_relevance: 0,
        usefulness: 1,
        faithfulness: "faithful",
      }),
    ).toBe(true);
    expect(labelComplete({ span_relevance: 0, usefulness: 1, faithfulness: "faithful" })).toBe(
      false,
    );
    expect(labelComplete({ span_validity: true, usefulness: 1, faithfulness: "faithful" })).toBe(
      false,
    );
    expect(
      labelComplete({ span_validity: true, span_relevance: 1, faithfulness: "", usefulness: 3 }),
    ).toBe(false);
  });

  it("maps keys to answers and moves along the axes", () => {
    expect(studyKey("y", 0)).toEqual({ patch: { span_validity: true }, step: 1 });
    expect(studyKey("N", 0)).toEqual({ patch: { span_validity: false }, step: 1 });
    expect(studyKey("0", 1)).toEqual({ patch: { span_relevance: 0 }, step: 2 });
    expect(studyKey("f", 2)).toEqual({
      patch: { faithfulness: "faithful" },
      step: 4,
      focusClaim: false,
    });
    expect(studyKey("u", 2)).toEqual({
      patch: { faithfulness: "unsupported" },
      step: 3,
      focusClaim: true,
    });
    expect(studyKey("3", 3)).toEqual({ patch: { error_category: "over_generalisation" }, step: 4 });
    expect(studyKey("5", 4)).toEqual({ patch: { usefulness: 5 } });
    expect(studyKey("Enter", 4)).toEqual({ submit: true });
    expect(studyKey("ArrowLeft", 0)).toEqual({ step: 0 });
    expect(studyKey("ArrowRight", 4)).toEqual({ step: 4 });
  });

  it("ignores a key that means nothing on the current axis", () => {
    expect(studyKey("y", 1)).toBeNull();
    expect(studyKey("7", 3)).toBeNull();
    expect(studyKey("6", 4)).toBeNull();
    expect(studyKey("f", 0)).toBeNull();
  });
});

describe("highlighting the blinded span", () => {
  const ctx = "Section 4.1  The Company may change these terms at any time without notice.";

  it("marks the evidence and the pieces rejoin to exactly the clause", () => {
    const parts = highlightParts(ctx, [[14, 74]]);
    expect(parts.map((p) => p.text).join("")).toBe(ctx);
    expect(parts.filter((p) => p.mark).map((p) => p.text)).toEqual([ctx.slice(14, 74)]);
  });

  it("copes with several, overlapping, out-of-range and empty spans", () => {
    const parts = highlightParts(ctx, [
      [40, 60],
      [14, 24],
      [20, 30],
      [500, 600],
      [5, 5],
    ]);
    expect(parts.map((p) => p.text).join("")).toBe(ctx);
    expect(parts.filter((p) => p.mark).map((p) => p.text)).toEqual([
      ctx.slice(14, 24),
      ctx.slice(24, 30),
      ctx.slice(40, 60),
    ]);
    expect(highlightParts(ctx, [])).toEqual([{ text: ctx, mark: false }]);
  });
});

describe("number formatting", () => {
  it("shows a dash for missing values instead of NaN", () => {
    expect(pct(0.756)).toBe("76%");
    expect(pct(null)).toBe("–");
    expect(pct(Number.NaN)).toBe("–");
    expect(num(0.6149)).toBe("0.61");
    expect(num(undefined)).toBe("–");
  });
});

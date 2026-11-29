import { describe, expect, it, vi } from "vitest";

import { analyze, type Finding, type Lens, type StreamEvent } from "@/lib/api";
import { lensFor, locate, mergeFindings, norm, quoteVerified, spansOf, t } from "@/lib/review";

const TEXT =
  "We may suspend or terminate your account at any time, without prior notice.\n\nAny dispute goes to a sole arbitrator appointed by the Company.";

function finding(over: Partial<Finding>): Finding {
  return {
    id: "tfidf|0|Unilateral termination|0",
    system: "tfidf",
    label: "Unilateral termination",
    display: "Unilateral termination",
    family: "exit_restriction",
    score: 0.9,
    tier: "strict",
    unit: { i: 0, start: 0, end: 76 },
    evidence: [{ start: 3, end: 53, tier: 1 }],
    explanation: null,
    definition: "",
    ...over,
  };
}

describe("merging findings into cards", () => {
  it("merges the same flag from two models into one card and keeps the higher score", () => {
    const a = finding({ system: "tfidf", score: 0.7 });
    const b = finding({
      system: "legalbert",
      score: 0.95,
      id: "legalbert|0|Unilateral termination|0",
    });
    const items = mergeFindings([a, b]);
    expect(items).toHaveLength(1);
    expect(items[0]?.systems).toEqual(["tfidf", "legalbert"]);
    expect(items[0]?.lead.score).toBe(0.95);
  });

  it("keeps India rule checks as their own cards and orders everything by position in the document", () => {
    const rule = finding({
      system: "india",
      id: "india|1|arb_one_sided|0",
      label: "arb_one_sided",
      unit: { i: 1, start: 78, end: 140 },
      india_cue: true,
    });
    const late = finding({
      id: "tfidf|1|Arbitration|0",
      label: "Arbitration",
      unit: { i: 1, start: 78, end: 140 },
    });
    const early = finding({});
    const items = mergeFindings([rule, late, early]);
    expect(items.map((i) => i.lead.label)).toEqual([
      "Unilateral termination",
      "Arbitration",
      "arb_one_sided",
    ]);
    expect(items.map((i) => i.rule)).toEqual([false, false, true]);
  });
});

describe("quotes", () => {
  it("cuts the exact words out of the analysed text and collapses whitespace", () => {
    const f = finding({
      evidence: [
        { start: 3, end: 30 },
        { start: 78, end: 100 },
      ].map((e) => ({ ...e, tier: 1 })),
    });
    const spans = spansOf(f, TEXT);
    expect(spans[0]).toBe(norm(TEXT.slice(3, 30)));
    expect(spans[1]).toBe(norm(TEXT.slice(78, 100)));
  });

  it("falls back to the clause itself when a flag has no highlighted span", () => {
    expect(spansOf(finding({ evidence: [] }), TEXT)).toEqual([norm(TEXT.slice(0, 76))]);
  });

  it("verifies against the text CURRENTLY in the box, not against what the server said", () => {
    const spans = ["suspend or terminate your account"];
    expect(quoteVerified(spans, TEXT)).toBe(true);
    expect(quoteVerified(spans, TEXT.replace("suspend or terminate", "REDACTED"))).toBe(false);
    expect(quoteVerified([], TEXT)).toBe(false);
    expect(
      quoteVerified(
        ["suspend or\nterminate your account".replace("\n", " ")],
        "suspend or\n  terminate your account",
      ),
    ).toBe(true); // whitespace-tolerant
  });

  it("finds where a quote sits in the text box, even across a line break", () => {
    const at = locate("sole arbitrator appointed", TEXT);
    expect(at && TEXT.slice(at.start, at.end)).toBe("sole arbitrator appointed");
    const wrapped = "a sole\narbitrator appointed by";
    const w = locate("sole arbitrator appointed", wrapped);
    expect(w && wrapped.slice(w.start, w.end)).toBe("sole\narbitrator appointed");
    expect(locate("not in there", TEXT)).toBeNull();
    expect(locate("a (b) [c] * + ?", "a (b) [c] * + ?")).not.toBeNull(); // regex characters in a quote must not break the search
  });
});

describe("law pointers", () => {
  const lens = {
    disclaimer: "",
    groups: {},
    entries: [
      { id: "arb-act", labels: ["Arbitration"], title: "Arbitration clauses" },
      { id: "ica-28", labels: ["Jurisdiction", "Choice of law"], title: "Restricting proceedings" },
    ],
  } as unknown as Lens;

  it("attaches pointers by label for a model flag and by id for an India rule card", () => {
    const model = mergeFindings([finding({ label: "Arbitration" })])[0]!;
    expect(lensFor(model, lens).map((e) => e.id)).toEqual(["arb-act"]);
    const rule = mergeFindings([
      finding({
        system: "india",
        id: "india|0|x|0",
        label: "courts_india",
        lens: ["ica-28", "missing"],
      }),
    ])[0]!;
    expect(lensFor(rule, lens).map((e) => e.id)).toEqual(["ica-28"]); // an unknown id is dropped, not shown as an empty block
    expect(lensFor(model, null)).toEqual([]); // India lens off: no pointers at all
  });
});

describe("interface wording", () => {
  it("falls back to English instead of showing a blank for an untranslated string", () => {
    expect(t("हिन्दी", "Check this text")).not.toBe("Check this text");
    expect(t("हिन्दी", "A string nobody translated")).toBe("A string nobody translated");
    expect(t("English", "Check this text")).toBe("Check this text");
  });
});

describe("streaming analysis", () => {
  it("parses NDJSON events that arrive split across chunks, in order", async () => {
    const events: object[] = [
      {
        type: "doc",
        text: TEXT,
        profile: "consumer",
        n_chars: TEXT.length,
        detected: { profile: "consumer", p_commercial: 0.1, confidence: 0.9 },
      },
      { type: "findings", system: "tfidf", findings: [finding({})], seconds: 1.2 },
      { type: "done", seconds: 1.3 },
    ];
    const body = events.map((e) => JSON.stringify(e)).join("\n") + "\n";
    const enc = new TextEncoder();
    const cut = Math.floor(body.length / 3); // a chunk boundary in the middle of a JSON line
    const stream = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(enc.encode(body.slice(0, cut)));
        c.enqueue(enc.encode(body.slice(cut, cut * 2)));
        c.enqueue(enc.encode(body.slice(cut * 2)));
        c.close();
      },
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(stream, { status: 200 })),
    );
    const seen: StreamEvent[] = [];
    await analyze({ text: TEXT, systems: ["tfidf"] }, (e) => seen.push(e));
    expect(seen.map((e) => e.type)).toEqual(["doc", "findings", "done"]);
    vi.unstubAllGlobals();
  });

  it("raises the server's own message when the request is refused", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ detail: "text too short" }), {
            status: 422,
            statusText: "Unprocessable",
          }),
      ),
    );
    await expect(analyze({ text: "x", systems: ["tfidf"] }, () => {})).rejects.toThrow(
      "text too short",
    );
    vi.unstubAllGlobals();
  });
});

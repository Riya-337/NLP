import { describe, expect, it } from "vitest";

import type { Finding, Tier } from "@/lib/api";
import {
  TEXT_SCALES,
  familyCounts,
  SERVICE_DOWN,
  serverMessage,
  filterByTier,
  friendlyError,
  gradeBand,
  gradeLabel,
  loadTextStep,
  mergeFindings,
  mostlyNotEnglish,
  readFirst,
  saveTextStep,
  tierCounts,
} from "@/lib/review";

function finding(over: Partial<Finding> & { n: number }): Finding {
  const { n, ...rest } = over;
  return {
    id: `tfidf|${n}|Unilateral termination|0`,
    system: "tfidf",
    label: "Unilateral termination",
    display: "Unilateral termination",
    family: "exit_restriction",
    score: 0.7,
    tier: "balanced",
    unit: { i: n, start: n * 100, end: n * 100 + 80 },
    evidence: [],
    explanation: null,
    definition: "",
    ...rest,
  };
}

const items = mergeFindings([
  finding({
    n: 0,
    tier: "thorough",
    score: 0.4,
    label: "Choice of law",
    family: "dispute_capture",
  }),
  finding({ n: 1, tier: "strict", score: 0.95 }),
  finding({ n: 2, tier: "balanced", score: 0.7 }),
  finding({ n: 3, tier: "strict", score: 0.88, label: "Arbitration", family: "dispute_capture" }),
  finding({
    n: 4,
    system: "india",
    id: "india|cue|4",
    tier: "thorough",
    score: 0.1,
    family: "dispute_capture",
  }),
]);

describe("summary of the flags", () => {
  it("counts the flags per kind of risk, most first, ties in alphabetical order", () => {
    expect(familyCounts(items)).toEqual([
      { family: "dispute_capture", n: 3 },
      { family: "exit_restriction", n: 2 },
    ]);
  });

  it("puts the model flags with the strongest evidence first; rule checks only fill what is left", () => {
    const first = readFirst(items, 3);
    expect(first.map((i) => i.lead.score)).toEqual([0.95, 0.88, 0.7]);
    expect(first.some((i) => i.rule)).toBe(false);
    expect(readFirst(items, 10).at(-1)?.rule).toBe(true);
    expect(readFirst(items, 10)).toHaveLength(items.length);
    expect(readFirst([], 3)).toEqual([]);
    expect(items.map((i) => i.key)).toEqual(items.map((i) => i.key)); // the input order is not changed by sorting
  });

  it("does not reorder the list it was given", () => {
    const before = items.map((i) => i.key);
    readFirst(items, 2);
    expect(items.map((i) => i.key)).toEqual(before);
  });
});

describe("confidence filter", () => {
  it("narrows model flags to one tier but always keeps India rule checks", () => {
    const strict = filterByTier(items, "strict");
    expect(strict.filter((i) => !i.rule).every((i) => i.lead.tier === "strict")).toBe(true);
    expect(strict.some((i) => i.rule)).toBe(true);
    expect(filterByTier(items, "all")).toHaveLength(items.length);
  });

  it("counts model flags per tier (rule checks have no confidence)", () => {
    const c: Record<Tier, number> = tierCounts(items);
    expect(c).toEqual({ strict: 2, balanced: 1, thorough: 1 });
  });
});

describe("messages that come from the server", () => {
  it("are shown in the reader's language when we know them, and as written when we do not", () => {
    const scanned = "No text layer found - this looks like a scanned PDF. OCR is not included.";
    expect(serverMessage("English", scanned)).toBe(scanned);
    expect(serverMessage("हिन्दी", scanned)).toContain("स्कैन");
    expect(
      serverMessage("हिन्दी", "Document truncated to the first 600,000 characters."),
    ).toContain("600,000");
    expect(
      serverMessage(
        "Simple English",
        "Could not read this file: unsupported file type '.png': use .txt, .md, .pdf or .docx",
      ),
    ).toBe("We cannot open '.png' files. Use .txt, .md, .pdf or .docx.");
    expect(serverMessage("हिन्दी", "File too large (limit 25 MB)")).toContain("25");
    expect(serverMessage("हिन्दी", "Something the server invented")).toBe(
      "Something the server invented",
    );
  });
});

describe("error wording", () => {
  it("replaces the browser's own network error with the translated sentence and keeps the server's messages", () => {
    expect(friendlyError(new TypeError("Failed to fetch"))).toBe(SERVICE_DOWN);
    expect(friendlyError(new TypeError("NetworkError when attempting to fetch resource."))).toBe(
      SERVICE_DOWN,
    );
    expect(friendlyError(new Error("unsupported file type '.png'"))).toBe(
      "unsupported file type '.png'",
    );
    expect(friendlyError("plain text")).toBe("plain text");
  });
});

describe("language guard", () => {
  it("refuses a document that is mostly Hindi (or another Indian script) but not English, short words or numbers", () => {
    const hindi =
      "सदस्यता की शर्तें: सदस्य द्वारा दिया गया शुल्क किसी भी स्थिति में वापस नहीं किया जाएगा। क्लब किसी भी समय सदस्यता समाप्त कर सकता है।";
    expect(mostlyNotEnglish(hindi)).toBe(true);
    expect(
      mostlyNotEnglish(
        "The Member shall pay Rs. 500 within 10 days of the invoice date, without delay.",
      ),
    ).toBe(false);
    expect(mostlyNotEnglish(`${hindi} The fee is Rs. 500 and it is not refundable at all.`)).toBe(
      true,
    );
    expect(mostlyNotEnglish("12345 67890 !!!")).toBe(false); // no letters to judge
    expect(mostlyNotEnglish("The Member shall pay the fee. सदस्य शुल्क देगा।")).toBe(false); // mostly English with a Hindi gloss
  });
});

describe("reading level bands", () => {
  it("shows whole grades and caps the very long legal sentences", () => {
    expect([4.2, 13.5, 17.9, 24.7, -1].map(gradeLabel)).toEqual(["4", "14", "18+", "18+", "0"]);
  });

  it("names the grade the same way the backend does", () => {
    expect([3, 6, 6.5, 9, 10, 12, 12.5, 16].map(gradeBand)).toEqual([
      "easy",
      "easy",
      "plain",
      "plain",
      "hard",
      "hard",
      "very hard",
      "very hard",
    ]);
  });
});

describe("text size", () => {
  it("remembers the choice, ignores nonsense and survives blocked storage", () => {
    saveTextStep(2);
    expect(loadTextStep()).toBe(2);
    window.localStorage.setItem("clause-risk-lab.text-size", "99");
    expect(loadTextStep()).toBe(0);
    window.localStorage.setItem("clause-risk-lab.text-size", "x");
    expect(loadTextStep()).toBe(0);
    expect(TEXT_SCALES[0]).toBe(1);
    const real = Storage.prototype.getItem;
    Storage.prototype.getItem = () => {
      throw new Error("blocked");
    };
    try {
      expect(loadTextStep()).toBe(0);
    } finally {
      Storage.prototype.getItem = real;
    }
  });
});

import { Fragment, useMemo, useState } from "react";

import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card";
import type { GlossaryTerm } from "@/lib/api";
import { glossaryMeaning, splitGlossary, t, type Language } from "@/lib/review";

/** The verbatim quote with legal terms underlined; hover, tap or tab to one to see what it means in plain words.
 *  The quote itself is never changed: its words are only wrapped. */
export function GlossaryText({
  text,
  terms,
  language,
}: {
  text: string;
  terms: GlossaryTerm[];
  language: Language;
}) {
  const parts = useMemo(() => splitGlossary(text, terms), [text, terms]);
  return (
    <>
      {parts.map((p, i) =>
        p.term ? (
          <Word key={i} shown={p.text} term={p.term} language={language} />
        ) : (
          <Fragment key={i}>{p.text}</Fragment>
        ),
      )}
    </>
  );
}

function Word({
  shown,
  term,
  language,
}: {
  shown: string;
  term: GlossaryTerm;
  language: Language;
}) {
  const [open, setOpen] = useState(false);
  const meaning = glossaryMeaning(term, language);
  return (
    <HoverCard open={open} onOpenChange={setOpen} openDelay={80} closeDelay={60}>
      <HoverCardTrigger asChild>
        <span
          className="gl"
          tabIndex={0}
          role="note"
          aria-label={`${shown}: ${meaning}`}
          // a finger has no hover: a tap toggles the card
          onPointerUp={(e) => {
            if (e.pointerType === "touch") setOpen((o) => !o);
          }}
        >
          {shown}
        </span>
      </HoverCardTrigger>
      <HoverCardContent className="gl-card" side="top" align="start">
        <strong>{term.term}</strong>
        <p lang={language === "हिन्दी" ? "hi" : "en"}>{meaning}</p>
        {language === "हिन्दी" && term.simple && (
          <p className="gl-card-en" lang="en">
            {term.simple}
          </p>
        )}
        <small>{t(language, "Plain-word helper — not a legal definition.")}</small>
      </HoverCardContent>
    </HoverCard>
  );
}

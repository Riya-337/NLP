# Clause Risk Lab — Lovable frontend (connected to the real backend)

A React 19 + TanStack Start + Tailwind 4 + shadcn/ui frontend, designed in Lovable and **wired to this project's analysis API**. It replaces the
demo data of the original prototype with live analysis; the other frontend in `../frontend` still exists and is the one the backend serves at
`http://127.0.0.1:8000/` (it also hosts the annotation tools).

## Run it

You need the backend running first (it does the analysis; the dev server proxies `/api/*` to it):

```sh
# 1. backend (from the project root)
python -m src.serve.app                 # http://127.0.0.1:8000

# 2. this frontend (from this folder)
bun install --frozen-lockfile --backend=copyfile
bun run dev                             # http://localhost:8080   (bound to this machine only)
```

* `node_modules` is meant to live on the data drive (a junction: `node_modules -> D:\contract-risk\lovable_deps\node_modules`). The folder it
  points to **must be named `node_modules`**, otherwise Node cannot resolve packages through the link.
* If packages come out empty (bun's hardlink backend does not work across drives), run `bun pm cache rm` and reinstall with `--backend=copyfile`.
* Another backend address: `CRISK_API=http://host:port bun run dev`.

## What is connected

| Screen / control | Backend |
|---|---|
| Sample selector (4 documents) | `GET /api/samples` |
| **Check this text** (results stream in per system) | `POST /api/analyze` (NDJSON): TF-IDF always, Legal-BERT if switched on, India rule checks with the India lens |
| Finding cards: exact words, three plain-language slots, confidence tier | the findings returned by the API; **the quote is re-verified in the browser** against the text in the box |
| English / Simple English / हिन्दी | `explanation.i18n`, label names and law-pointer translations from the API (hand-written, not reviewed by a native speaker) |
| India lens | `GET /api/india/lens`: reading pointers per flag (statute, who it applies to, status, "may not apply to this kind of document") |
| Show in text / Mark as reviewed / Export (Markdown, in the chosen language) | browser only |
| Translate (quote or whole clause, ten Indian languages, Better/Light) | `GET /api/mt/status`, `POST /api/translate` (offline models; the first press starts a worker that ends when idle) |
| Listen | the browser's own speech voice (hidden if the device has none for the language) |
| Upload `.txt` / `.pdf` / `.docx` | `.txt` read in the browser; the others `POST /api/extract` |
| **Word helper**: legal terms in a quote are underlined; hover, tap or Tab to one for its meaning (Simple English, or Hindi) | `GET /api/glossary` (the quote itself is never changed) |
| **Test the highlight** (counterfactual probe): re-scores the clause with the highlighted words removed, and with only them kept; also for *your own selection* in the text box | `POST /api/probe` (TF-IDF, or Legal-BERT on consumer terms) |
| **Review states and shortcuts**: Reviewed, Needs a lawyer, Dismiss (with "show dismissed"); `j` / `k` move, `r` `l` `d` mark, `Esc` clears; Markdown export carries the marks | browser only (off while you type in a box) |
| **Indian sample**: add a document, label each unit with keys `1`–`8` / `0`, agreement and export | `/api/fresh/*` |
| **Faithfulness study**: protocol, codebook, blinded annotation (keys `y n 0 1 2 f p u c 1-6`), agreement and pilot gate, adjudication, unblinded results | `/api/study/*` |
| Results page figures, the "still missing" list, the Indian-sample count in the sidebar | read live from `/api/results/summary`, `/api/fresh/docs`, `/api/study/state`, `/api/india/lens` |

The research prose (Method, limitations, the highlight-quality summary) is static text.

**Careful with the two annotation screens:** they write to `data/annotations/`. *Freeze codebook* and *Build sample* ask for confirmation because they cannot be
taken back. To try them without touching the real study, point the backend at a throw-away folder first
(`set CRISK_ANNOTATIONS=D:\tmp\demo_annotations`, then `python scripts/seed_demo_study.py`, then start the backend).

## Not included (compared with `../frontend`)

The text-size control and the interactive Results charts (this frontend shows the figures as numbers and short bars). Everything else in `../frontend` has an
equivalent here.

## Privacy

Everything runs on this machine. The browser only contacts `localhost`; the dev server is bound to `127.0.0.1` (the Lovable default binds every
network interface, which would expose the unauthenticated API to the local network). The `lovable-*` error-reporting files are hooks that do nothing
outside Lovable's own editor preview.

## Tests

```sh
bun run test      # routing, review logic (merging, quote verification, law pointers, streaming), review states and shortcuts,
                  # the word-helper matcher, probe helpers, and the annotation helpers (labels, study form, key maps, span highlighting)
npx tsc --noEmit  # strict types
npx eslint src    # lint (the only warnings are in the template's own components/ui files)
bun run build     # production build
```

Not legal advice. Research prototype.

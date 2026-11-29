# Clause Risk Lab: the app (frontend)

A React 19 + TanStack Start + Tailwind 4 + shadcn/ui app, **wired to this project's analysis API**. It is the only frontend of the project.

## Run it

The analysis service must run first (it does the analysis; the dev server forwards `/api/*` to it):

```sh
# 1. the analysis service (from the project root)
python -m src.serve.app                 # http://127.0.0.1:8000

# 2. this app (from this folder)
bun install --frozen-lockfile --backend=copyfile
bun run dev                             # http://127.0.0.1:8080   (bound to this machine only)
```

* `node_modules` lives on the data drive (a junction: `node_modules -> D:\contract-risk\frontend_deps\node_modules`). The folder it
  points to **must be named `node_modules`**, otherwise Node cannot resolve packages through the link.
* If packages come out empty (bun's hardlink backend does not work across drives), run `bun pm cache rm` and reinstall with `--backend=copyfile`.
* Another service address: `CRISK_API=http://host:port bun run dev`. Another port: `bun run dev --port 8082`.

## Languages

English, Simple English and Hindi. Every piece of interface text goes through `t(language, "English sentence")` (`src/lib/i18n.ts`); the wording
is in one catalog, `src/lib/messages.ts` (`"English sentence": [simple English, हिन्दी]`). `src/test/i18n.test.ts` fails when text on the main
screens bypasses the catalog or a sentence has no Simple English or Hindi wording. The two annotation screens (Indian sample, Faithfulness study)
are tools for the research team and stay in English.

## What is connected

| Screen / control | Backend |
|---|---|
| Sample selector (4 documents) | `GET /api/samples` |
| **Document type** (detect / consumer terms / business contract) and **Check this text** (results stream in per system) | `POST /api/analyze` (NDJSON): TF-IDF always, Legal-BERT if switched on, India rule checks with the India lens |
| Finding cards: exact words, plain-language slots, confidence tier, "In short" | the findings returned by the API; **the quote is re-verified in the browser** against the text in the box |
| **In plain words**: the clause reworded, what changed, reading level, unclear wording | `POST /api/simplify`, `GET /api/vague` |
| English / Simple English / हिन्दी | `explanation.i18n`, label names and law-pointer translations from the API, plus `src/lib/messages.ts` |
| India lens | `GET /api/india/lens`: reading pointers per flag |
| Translate (quote, whole clause, or the clause in plain words; Hindi; Better/Light) | `GET /api/mt/status`, `POST /api/translate` (offline models; the first press starts a worker that ends when idle) |
| Word helper | `GET /api/glossary` (the quote itself is never changed) |
| Test the highlight (counterfactual probe) | `POST /api/probe` |
| Upload `.txt` / `.pdf` / `.docx` | `.txt` read in the browser; the others `POST /api/extract` |
| Review states, summary, confidence filter, text size, Listen, Markdown export | browser only |
| **Indian sample** and **Faithfulness study** | `/api/fresh/*`, `/api/study/*` |
| Results page figures, the "still missing" list | `/api/results/summary`, `/api/fresh/docs`, `/api/study/state`, `/api/india/lens` |

**Careful with the two annotation screens:** they write to `data/annotations/`. *Freeze codebook* and *Build sample* ask for confirmation because they cannot be
taken back. To try them without touching the real study, point the service at a throw-away folder first
(`set CRISK_ANNOTATIONS=D:\tmp\demo_annotations`, then `python scripts/seed_demo_study.py`, then start the service).

## Privacy

Everything runs on this machine. The browser only contacts `localhost`; the dev server is bound to `127.0.0.1` so that the unauthenticated API
is not exposed to the local network.

## Checks

```sh
bun run test      # review logic, translations (catalog completeness), summary and filters, word helper, probe, annotation helpers
npx tsc --noEmit  # strict types
npx eslint src    # lint (the only warnings are in the generated components/ui files)
bun run build     # production build
```

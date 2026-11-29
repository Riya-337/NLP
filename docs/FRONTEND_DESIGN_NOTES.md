# Frontend design notes: what similar applications do, and what this app took from them

The app in `frontend/` (designed from the prompt in `FRONTEND_PROMPT.md`) is the **only** frontend. The earlier in-house React
frontend was removed once everything it did had been ported (text size, summary, filters, plain words, translation, study screens). Every UI idea below is reflected there.

## What was reviewed

| Application / source | Pattern worth borrowing | Where it landed here |
|---|---|---|
| **ToS;DR** (Terms of Service; Didn't Read), [about page](https://edit.tosdr.org/about) | An overall rating plus a short list of key points per service, each marked good / mediocre / alert; every point can be discussed | The **Review summary** card (counts by risk family and "Start with these"). **No overall letter grade**: a grade for a whole document would be an invented measure here, since the flags are calibrated per clause, not per document |
| **Polisis / Pribot**, [coverage](https://www.weforum.org/stories/emerging-technologies/we-know-you-arent-reading-your-privacy-policy-but-this-ai-will-do-it-for-you/) | Visualise rather than summarise in prose; show only "the interesting stuff"; lower the cost of access; be honest that the human still has to check | Family-coloured icon chips and the summary card above the details; the "review aid, not a verdict" note beside the summary; the reviewer-setting sentence that states measured precision and recall |
| **AI contract-review tools** (Spellbook, Luminance, LawGeex; one designer's case study of an unnamed product, [source](https://www.katehuezo.com/intellext/uxd)) | Evidence highlighted in the document, a confidence indicator, a plain-language reason, side-by-side comparison, a risk overview | Highlighted verbatim evidence with a minimap, confidence tiers, three-slot plain-language reasons, *Compare systems*, the summary card. The vendors' own sidebars are not documented publicly, so nothing was copied from them beyond these generic patterns |
| **Google's UX playbook for Indian languages**, [PDF](https://thinkwithgoogle.com/_qs/documents/13326/App_and_website_localization_for_Indian_users.pdf) | Conversational wording, key information easy to find, lean on visuals, prioritise voice; literal translations of complex words are not understood | Plain wording and Simple English; the English legal term kept in brackets inside Hindi (`मध्यस्थता (arbitration)`); icons that carry the risk family; **🔊 Listen** (the device's own voice); the glossary "word helper" |
| **Voice-first legal prototypes for Indian users** (a hackathon write-up, [AWS Builder post](https://builder.aws.com/content/3JbS9AUvNvKsmPz3Qln9rJqFzn7/how-do-you-design-software-for-someone-who-cant-read-inside-our-voice-native-ux-for-rural-bharat)) | Reading legal terms aloud in Hindi so a user can check a clause by ear | The Listen button. It is a design idea from a write-up with no evaluation, so treat it as such |

The evidence for these patterns is thin: most sources are vendor pages, a playbook and write-ups, not controlled studies. They justify the
choices as reasonable defaults, not as proven. The app has not been user-tested with real readers; that is the obvious next step.

## The visual system

Ivory paper, navy ink, brass rules; serif headings (system serif stack, no web fonts are loaded, so nothing is requested from third parties);
small-caps card labels; a double rule under page titles; a scales-of-justice mark (never the national emblem or the Ashoka symbols, whose use is
restricted). Risk families are colour **and** icon, so colour is never the only signal. Light and dark themes; a text-size control; Hindi gets a
Devanagari-friendly font stack and a taller line height.

## Responsive behaviour

Wide: filters | document | findings. Under 1080 px: one pane at a time through three tabs (Findings · Document · Filters), with the summary card on
top of Findings. Under 1000 px the top bar wraps so the page links keep their own row. Wide tables scroll inside their own box instead of widening the
page.

## Honest limits of the interface

* The Hindi and Simple English wording is hand-written and has not been reviewed by a lawyer; machine translation of the quote is a separate, labelled feature.
* Listen needs a device voice for the language; with none, the button is hidden rather than reading Hindi in an English voice.
* The on-device browser translator is optional, differs by browser, and can hang; the button gives up after six seconds.
* The first Translate press starts the worker (about 5 s for the small model, 10 s for NLLB); later presses take 1 to 3 s until the idle limit ends it. A *Better / Light* switch shows each model's memory cost.
* Text size uses CSS `zoom`; very old browsers ignore it.

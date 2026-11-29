# How to run and test Clause Risk Lab

This guide is written in simple English. Follow the steps in order. Every step says what you should see.

> Clause Risk Lab is a **reading aid**. It points at parts of a contract that may be worth a closer look.
> It does **not** say a clause is legal or illegal, fair or unfair. It is not legal advice.

---

## 1. What you need

* Windows with the project folder `C:\Users\Shreya\OneDrive\Desktop\NLP`.
* The Python environment on the D: drive: `D:\contract-risk\venv`.
* `bun` (a small tool that starts the web page). Check it with `bun --version`.
* Nothing else to download. The big files (models) are already on the D: drive.

A normal check needs about **320 MB** of memory. Legal-BERT needs about 1.5 GB more, and translation needs 1 to 2 GB (see section 6).

---

## 2. Start the app (two terminals)

**Terminal 1: the analysis service** (this is the "brain"; it keeps running)

```powershell
cd C:\Users\Shreya\OneDrive\Desktop\NLP
D:\contract-risk\venv\Scripts\python.exe -m src.serve.app
```

You should see a line like `Uvicorn running on http://127.0.0.1:8000`.

**Terminal 2: the web page**

```powershell
cd C:\Users\Shreya\OneDrive\Desktop\NLP\frontend
bun run dev
```

You should see `Local: http://127.0.0.1:8080/`.

**Open <http://127.0.0.1:8080> in your browser.**

You should see the page *"Understand what you're signing."* and a message *"Connected to the local analysis service"*.
If you see a red message *"Could not reach the analysis service"*, Terminal 1 is not running.

To stop: press `Ctrl + C` in each terminal.

> Nothing heavy runs when the page is open and idle. The service uses about 320 MB once it has warmed up (it loads its small models
> in the background, so the first check is quick; measured on this computer). The big models (Legal-BERT, translation) start only when you press a button that needs them, and they close by
> themselves after 2 minutes of rest. Nothing uses the GPU unless you switch Legal-BERT on.

---

## 3. A 10-minute tour

1. **Pick a sample.** Top right: *Start with a sample*. Keep *Sample · Indian e-commerce terms*.
2. **Press "Check this text".** After about a second, flags appear on the right.
   Above the list you see **At a glance** (how many flags in each kind of risk, and three to *Read these first*).
3. **Read one card.** Each card shows:
   * a confidence word (*High confidence / Likely / Possible*) and the kind of risk;
   * **In short**: one easy sentence;
   * **The exact words in the document**, with *Quote verified* (the app checks the quote is really in your text);
   * *What it says*, *Why it may matter*, *What to check*;
   * a **reading pointer** about Indian law (click it to open). It is a pointer to read, not a legal decision.
4. **Word helper.** Words with a dotted line (for example *sole discretion*) open a small card with an easy meaning.
   Hover with the mouse, or tap on a phone.
5. **In plain words.** On a card press *In plain words*. You see the clause in everyday words, a list of the words that were
   swapped, how the reading level changed (for example *grade 14 → grade 9*), and **words that can be read in more than one way**
   (like *sole discretion* or *from time to time*) with a question you can ask.
6. **Translate into Hindi.** Press *Translate…*. Choose *Quote*, *Whole clause* or *Whole clause, in plain words*
   (the plain version usually translates better). Choose *Quality*: *Better* is slower and needs more memory.
7. **Test the highlight.** Press *Test the highlight…* then *Run the test*. It checks whether the highlighted words are really why
   the flag was raised. This tests the tool, not the contract.
8. **Mark your own progress.** *Mark as reviewed*, *Needs a lawyer*, or *Dismiss* (hide). Keyboard: `j`/`k` move, `r`, `l`, `d`, `Esc`.
9. **Filters.** *All / High confidence / Likely / Possible* narrow the list. **A−/A+** makes the text bigger.
10. **Export.** *Export* saves a Markdown file of your review (hidden flags are left out).

**Languages.** At the top choose **English**, **Simple English** or **हिन्दी**. Nothing is checked again: only the words change.
Your choice is remembered.

### The two research pages (you can skip these)

These two pages are for the people who run the research. You do **not** need them to check a contract.
Both are available in **English, Simple English and हिन्दी**, like the rest of the app.

**Indian documents** (menu: *Indian documents*)

* **What it is for:** building a small answer key. You read real Indian documents (for example the terms of an online shop or app,
  or a government contract such as CPWD, MoRTH or GeM) and mark which sentences contain one of **eight kinds of unfair term**.
  The app compares its checker with your marks **as you go**: see *Does the checker agree with your marks?* at the bottom of this
  page, and at the top of *Results*. For each of the eight kinds it shows how many of your marks the checker found, how many
  extra flags it gave, and it lists the sentences where you and the checker differ. The numbers move when you mark more.
  You can compare TF-IDF (fast) or Legal-BERT (slower), and choose how easily the checker flags. To keep the numbers for your
  report, run `python -m src.experiments.fresh_eval` once (it also compares with the public test set).
* **What it is not:** it does not check whether *your own* contract is "proper". For that, use *Check a contract*.
* The eight kinds are fixed: *limitation of liability, unilateral termination, unilateral change, content removal, contract by using,
  choice of law, jurisdiction, arbitration*. Each one is shown with a plain definition and an example sentence. A sentence can have
  none (it is "fair") or several.
* Use **real documents** (terms of an Indian online shop or app, a government works contract). A blank template taken from a website,
  for example a fashion-design contract, is a poor fit: these eight kinds mostly appear in consumer terms of service, so most
  sentences will simply be "fair". If a document is not from India, choose *Another country* when you add it.
* To try it: *Add a document*, paste the text (at least 500 characters), press *Add and split into sentences*, then press `1` to `8`
  for a kind or `0` for fair. Your marks are saved at once.
* **Added the wrong document?** Press the small bin icon next to it. This removes the document and every mark made on it, and it cannot
  be undone. It is not possible any more once the study items have been picked (see *Explanation study* below).

**Results** (menu: *Results*)

* The **top** of the page is live. *The last contract you checked* summarises what the checker found on the *Check a contract* page
  (flags per kind of risk, how sure the checker was, how long each check took, your review progress). *Does the checker agree with
  your marks?* is the same comparison as on *Indian documents*. Check a contract, or mark some sentences, and these change.
* **Below** are the saved research figures. They were measured earlier on public test sets and do not change when you check a contract.

**Explanation study** (menu: *Explanation study*)

* **What it is for:** a small study for the project report. Two people rate whether each plain-language reason really follows from
  the exact words of the clause, without being told which tool wrote it.
* The *Steps* tab shows the order: *Lock the rules (freeze the codebook)*, *Pick the items*, practice round, main round,
  *Settle disagreements*, *Results*.
* **What does "freeze the codebook" do?** The codebook is the rule book the two people follow when they rate. Freezing saves a
  fingerprint (hash) of it, and the date, in one small file: `data/annotations/study/codebook.lock.json`. If anyone changes the
  rules afterwards, the page shows *changed after locking*, so nobody can quietly change the rules after seeing results.
  * It affects **only this study**. It does not change the contract checker, the *Check a contract* page or any other page.
  * The app has no "unfreeze" button, so press it once, when the rules are final and before anyone rates.
  * It is not dangerous. If you press it by mistake **before** you pick the items, close the app and delete that one small file;
    nothing else depends on it yet.
* To look at all the study screens with toy data, without touching the real study (PowerShell, one window for all three lines):

  ```powershell
  $env:CRISK_ANNOTATIONS = "D:\tmp\demo_annotations"
  D:\contract-risk\venv\Scripts\python.exe scripts\seed_demo_study.py
  D:\contract-risk\venv\Scripts\python.exe -m src.serve.app
  ```

  The seed script refuses to run unless that variable points away from `data\annotations`.

---

## 4. Test with the documents in `docs\test_documents`

All of these are **made up for this project**. They are not real agreements.
To use one: open the `.txt` file, copy everything, paste it into the big text box (or press *Choose a file* and pick it).
**Choose the Document type** as shown. *Detect automatically* is often right for consumer terms, but not always (see the note after the table).

| File | What it is | Document type to choose | What you should see (TF-IDF + India checks) |
|---|---|---|---|
| `01_gym_membership.txt` | Gym membership terms | Consumer terms | 6 model flags: *Unilateral change, Unilateral termination, Limitation of liability, Choice of law, Jurisdiction, Arbitration*. India checks: *Arbitrator chosen by one party, Exclusive courts named, GST / taxes, Governing law: India, Indemnity, Seat of arbitration*. |
| `02_rental_leave_and_license.txt` (also `.docx`) | Flat rental (leave and licence) | Consumer terms | 4 model flags: *Unilateral termination, Arbitration, Jurisdiction, Choice of law*. India checks: *Arbitrator chosen by one party, Exclusive courts named, Governing law: India, Stamp duty*. |
| `03_employment_offer.txt` | Job terms with a bond and non-compete | **Business contract** | 19 flags. Look for *Non-Compete* (4), *Ip Ownership Assignment* (1), *Termination For Convenience* (2), *Liquidated Damages* (5, this is where the training bond is caught). Some flags such as *Change Of Control* are noise: the business-contract model was trained on US company contracts. India checks: *Arbitrator chosen by one party, Seat of arbitration*. |
| `04_loan_app_terms.txt` (also `.pdf`) | Instant-loan app terms | Consumer terms | 6 model flags: *Contract by using, Unilateral change, Limitation of liability, Arbitration, Jurisdiction, Choice of law*. India checks: *GST / taxes, Governing law: India, Seat of arbitration*. |
| `05_fair_library_terms.txt` | A fair, balanced library membership (the **control**) | Consumer terms | Only about 2 to 3 flags (*Unilateral change*, *Limitation of liability*). It is much fewer than the others. Read them: the library gives 30 days' notice and a refund, so the flags are only "worth a look", not problems. **A flag is not a verdict.** |
| `06_all_caps_disclaimer.txt` | A shouted ALL-CAPITALS disclaimer | Consumer terms | 4 flags (*Limitation of liability, Unilateral termination, Unilateral change, Contract by using*). Press *In plain words*: the capitals are turned into normal letters and the long sentence is cut into shorter ones. |
| `07_hindi_text_should_be_refused.txt` | A paragraph in Hindi | (any) | A red message: *"This text is mostly not in English letters. The checker reads English contracts only: paste the English version."* Nothing is analysed. |
| Built-in sample 1 (*Indian e-commerce terms*) | Fictional Indian shop terms | Detect automatically (it finds *Consumer terms*) | 14 model flags; 6 India checks. |
| Built-in sample 2 (*Indian works contract*) | Fictional government works contract | Detect automatically (it finds *Business contract*) | 12 model flags; 10 India checks (including *Compensation for delay, Force majeure, Indemnity, Stamp duty*). |

**With Legal-BERT on** (switch *Legal-BERT* on, then *Check this text*): for consumer terms it runs a second model on the same text.
Two models that flag the same clause are shown on one card with *2 systems agree*. Expect *both* counts like 5 of 6 for the gym terms.
The first Legal-BERT run takes a few seconds (it loads the model). Legal-BERT only works for consumer terms; for a business contract
it says it is not available. Turn on *Show only where systems agree* to keep only the clauses both models flagged.

**Why the Document type matters.** The tool guesses the type from the style of the text. A formal consumer document
("The Member shall…") can look like a business contract. When the guess is a close call you will see a yellow note:
*"The document type was a close call…"*. Choose the type yourself and press *Check this text* again.
Example: the gym terms read as a business contract give odd flags such as *Change Of Control*; as consumer terms they give the six
sensible ones above.

**Numbers can differ a little** on another computer, but the labels should be the same. If a number is very different, tell the team.

### Real documents you can try (we have **not** tested these ones)

Download the current text from the official website and paste it. Real documents change, so we cannot promise exact numbers.
What a good result looks like:

| Document (where to find it) | Document type | What to expect |
|---|---|---|
| Terms of Use of an Indian online platform (shopping, food delivery, payments, ride apps): the "Terms of Use" link on its website | Consumer terms | Several flags among *Unilateral change, Unilateral termination, Limitation of liability, Arbitration, Jurisdiction, Choice of law*; India checks such as *Governing law: India* and *Exclusive courts named*. Check that every quote is verified and read two or three cards. |
| CPWD *General Conditions of Contract* (works contracts of the Central Public Works Department; on cpwd.gov.in) | Business contract | Flags such as *Liquidated Damages* and *Termination For Convenience*; India checks such as *Compensation for delay, Force majeure, Stamp duty, Arbitration under the 1996 Act*. Very long (the app reads up to 600,000 characters): start with one chapter, or you will get a very long list. |
| GeM *General Terms and Conditions* (Government e-Marketplace; on gem.gov.in) | Business contract | A mix of the above; look at how the *Indemnity* and *Arbitration* clauses are read. |
| A government bank or telecom *Customer Agreement* (the PDF on the provider's website) | Consumer terms | Compare with the fair control `05_fair_library_terms.txt`: it should get more flags. |

These are **pointers to read**, not a verdict on the company. A long real document can take a few seconds (about 3 seconds for 230,000 characters with the default model).

### Files and bad input

| Try this | What you should see |
|---|---|
| Choose `02_rental_leave_and_license.docx` or `04_loan_app_terms.pdf` | The text appears in the box; a message says how many characters (and pages) were read. Same flags as the `.txt`. |
| Choose a picture or a `.zip` | A message: *unsupported file type*. Nothing changes. |
| Delete most of the text so only a few words stay, press *Check this text* | *"Add a few sentences first: the text is too short to review."* |
| Check a text, then edit a quoted sentence in the box | That card now says *"Not found in edited text"*: the quote check is live. |

---

## 5. Checking the three languages

Open one card (for example *Unilateral change* in `01_gym_membership.txt`) and switch the language at the top.
You should see **different words each time**, not the same sentence three times:

| | |
|---|---|
| **English** | *The provider says it can change terms at any time.* — *The rules you agreed to can shift after you sign up, and you may have no chance to object.* |
| **Simple English** | *The company says it can change terms at any time.* — *The rules can change after you join, and you may not get a say.* In short: *The company can change the rules whenever it wants.* |
| **हिन्दी** | *कंपनी कहती है कि वह कभी भी शर्तों को बदल सकती है।* — *आपके जुड़ने के बाद भी नियम बदल सकते हैं, और हो सकता है आपको आपत्ति करने का मौका न मिले।* |

Also check that **every** word on the screen changes: the top bar, the buttons, the banner, the list, the *Results* and *Method* pages,
the translate box, the plain-words box and the error messages. The only English you should still see in Hindi mode is:
the quote itself (it is the contract's own wording), product names (*TF-IDF, Legal-BERT, GST*), the optional
*In English* line under a Hindi explanation, and, on the two research pages (*Indian documents* and *Explanation study*), the
example sentences, the clauses and the reasons being rated (they are contract wording). Open both research pages in all three
languages: the explanation boxes, the buttons, the tables and the *Freeze* question should all change.

**Simple English vs English.** Simple English uses everyday words and short sentences ("*The company can end your account*"
instead of "*The provider may terminate the membership*"). The *In plain words* button does the same for the **contract's own
sentences** (for example *at its sole discretion* → *as it decides*), and shows the reading grade before and after.

**About the Hindi.** It is written by hand, not machine translated, and uses the same legal words as expert Hindi legal text
(*खंड* = clause, *अनुबंध* = contract, *मध्यस्थता* = arbitration, *क्षेत्राधिकार* = jurisdiction).
**A lawyer has not checked it.** The *Translate* button is a different thing:
it is a computer translation of the contract's own words and is always labelled *Machine translation*.

---

## 6. If the computer is short of memory

* A normal check and TF-IDF use very little memory.
* *Legal-BERT* uses the graphics card (about 2.5 GB of video memory while it works) and gives it back after 2 minutes of rest.
* *Translate → Better* uses about **2 GB** of memory while it works; *Light* about 1 GB. Each closes about 2 minutes after you stop.
* If there is not enough free memory for *Better*, the *Light* model answers and the box says:
  *"Memory is low on this computer, so the smaller model answered. Close some applications and translate again for the better translation."*
* If nothing fits you get a plain message, not a frozen computer.

---

## 7. Run the automatic tests

```powershell
cd C:\Users\Shreya\OneDrive\Desktop\NLP
D:\contract-risk\venv\Scripts\python.exe -m pytest tests -q
```

You should see `passed` for all tests (one test is skipped on purpose: it loads the big translation model).

```powershell
cd C:\Users\Shreya\OneDrive\Desktop\NLP\frontend
bun run test
npx tsc --noEmit
npx eslint src
```

`bun run test` should end with all tests passed; `tsc` and `eslint` should show no errors (a few harmless warnings about
`react-refresh` in `components/ui` are normal).

The frontend tests include one that fails if any text on the main screens is not translated, or if the Simple English or
Hindi wording is missing for any sentence.

---

## 8. If something goes wrong

| What you see | What to do |
|---|---|
| *Could not reach the analysis service* | Start Terminal 1 (step 2). |
| The page is blank or says `bun` is not found | Install bun (`npm install -g bun`) or run `npx vite dev` inside `frontend`. |
| *Legal-BERT: unavailable* | It only works for *Consumer terms*. Choose that type. |
| *Translate* shows *Not enough free memory* | Close the browser tabs and other programs, then try again, or choose *Quality → Light*. |
| *Translate* button is missing | The translation model is not installed. Run `python scripts/download_mt.py` (small Hindi model, 306 MB) or `python scripts/download_mt.py nllb` (better, 2.5 GB download). |
| Port 8000 or 8080 is already in use | Close the old terminal first. |
| *Explanation study*: *Pick the items* says *no flagged predictions found* | Run `python -m src.experiments.collect_utos_preds` once (CPU only, about 5 minutes), then try again. |
| You added a document that does not belong (for example a template that is not Indian) | *Indian documents*: press the bin icon next to it. If you want to keep it as an example, add it again and choose *Another country*. |
| You pressed *Lock the rules* by mistake | Close the app and delete `data/annotations/study/codebook.lock.json`. Only do this before you have picked the items. |

---

## 9. Things the app cannot do (so you are not surprised)

* It reads **English** contracts only. Hindi or other Indian-language documents are refused with a message.
* The flags come from models trained on public US and EU contracts and consumer terms. They are **pointers, not judgments**,
  and a fair document can still get a flag (see the library control).
* The Indian-law pointers are short, curated notes. Seven of the ten are still marked *To verify* by a lawyer.
* The Hindi interface wording and the *Simple English* wording were written for this project and have not been checked by a lawyer.
  When you test, please read the Hindi yourself and tell us anything that sounds wrong.
* *Translate* is a computer translation. The English wording is what the contract says.

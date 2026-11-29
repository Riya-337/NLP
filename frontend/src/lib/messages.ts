/**
 * Every piece of interface wording, in the two languages besides English. The key IS the English sentence.
 *
 *   "English sentence": [simple English, हिन्दी]
 *
 * "=" in the first slot means "the same as the English". A "|" splits a singular and a plural form. {name} is filled in by t().
 *
 * Simple English is NOT just shorter English: everyday words, short sentences, "you", no legal or technical terms where a plain word
 * exists. Hindi is written by hand (not machine translated) with the legal terms the rest of the project uses (खंड = clause,
 * अनुबंध = contract, मध्यस्थता = arbitration, क्षेत्राधिकार = jurisdiction), checked against the expert English-Hindi legal text MILPaC
 * (see reports/tables/hindi_terms_check.json). The wording has not been reviewed by a lawyer; the app says so.
 *
 * src/test/i18n.test.ts fails when a key used in the code is missing here, or when visible text bypasses t().
 */
export const MESSAGES: Record<string, readonly [simple: string, hi: string]> = {
  // ── review screen: header, sample picker, banner ──────────────────────────────────────────────────
  "A clearer first read": ["An easier first read", "पहली बार पढ़ने का आसान तरीका"],
  "Understand what you’re signing.": [
    "Know what you are agreeing to.",
    "समझें कि आप किस पर हस्ताक्षर कर रहे हैं।",
  ],
  "Explore the wording, check what it says, and see what may be worth a closer look.": [
    "Read the words, see what they say, and find the parts that need a closer look.",
    "शब्दों को पढ़ें, समझें कि उनमें क्या लिखा है, और देखें कि किन हिस्सों पर ज़्यादा ध्यान देना चाहिए।",
  ],
  "Start with a sample": ["Try a sample first", "नमूने से शुरू करें"],
  "Sample · Indian e-commerce terms": [
    "Sample: Indian online shop terms",
    "नमूना · भारतीय ई-कॉमर्स की शर्तें",
  ],
  "Sample · Indian works contract": [
    "Sample: Indian building-work contract",
    "नमूना · भारतीय निर्माण-कार्य अनुबंध",
  ],
  "Sample · US-style consumer terms": [
    "Sample: US-style customer terms",
    "नमूना · अमेरिकी शैली की उपभोक्ता शर्तें",
  ],
  "Sample · US-style supply agreement": [
    "Sample: US-style supply contract",
    "नमूना · अमेरिकी शैली का आपूर्ति अनुबंध",
  ],
  "Consumer terms": ["Customer terms", "उपभोक्ता की शर्तें"],
  "Works contract": ["Building-work contract", "निर्माण-कार्य अनुबंध"],
  "Commercial contract": ["Business contract", "व्यावसायिक अनुबंध"],
  "consumer terms": ["customer terms", "उपभोक्ता की शर्तें"],
  "commercial contract": ["a business contract", "व्यावसायिक अनुबंध"],
  Sample: ["=", "नमूना"],
  "Your text": ["=", "आपका पाठ"],
  "Analysing on this computer…": ["Checking on this computer…", "इसी कंप्यूटर पर जाँच हो रही है…"],
  "Analysed in {s}s · {kind} (auto-detected)": [
    "Checked in {s}s · looks like {kind}",
    "{s} सेकंड में जाँच हुई · {kind} (अपने-आप पहचाना गया)",
  ],
  "Connected to the local analysis service": [
    "Connected to the checker on this computer",
    "इसी कंप्यूटर की जाँच-सेवा से जुड़ा है",
  ],
  "{n} in {s}s": ["=", "{n} · {s} सेकंड में"],
  unavailable: ["not available", "उपलब्ध नहीं"],
  "Review aid, not legal advice. Your text is analysed here and never sent to a third party.": [
    "A reading aid, not legal advice. Your text is checked here and never sent to anyone else.",
    "यह पढ़ने में मदद करने वाला साधन है, क़ानूनी सलाह नहीं। आपका पाठ यहीं जाँचा जाता है और किसी तीसरे पक्ष को नहीं भेजा जाता।",
  ],
  LIVE: ["DONE", "जाँच पूरी"],
  READY: ["=", "तैयार"],
  "Could not reach the analysis service. Start it with: python -m src.serve.app": [
    "Cannot reach the checker. Start it with: python -m src.serve.app",
    "जाँच-सेवा तक नहीं पहुँच सके। इसे इस तरह शुरू करें: python -m src.serve.app",
  ],
  "This text is mostly not in English letters. The checker reads English contracts only: paste the English version of the document.":
    [
      "This text is mostly not in English letters. The checker reads English contracts only. Paste the English version of the document.",
      "यह पाठ ज़्यादातर अंग्रेज़ी अक्षरों में नहीं है। जाँच-सेवा केवल अंग्रेज़ी अनुबंध पढ़ती है: दस्तावेज़ का अंग्रेज़ी रूप डालें।",
    ],
  "No text layer found - this looks like a scanned PDF. OCR is not included.": [
    "This PDF has no text we can read. It looks like a scan (a photo of paper), and we cannot read scanned pages. Copy the text from the original document and paste it here.",
    "इस PDF में पढ़ने लायक पाठ नहीं मिला। यह शायद स्कैन की हुई प्रति है, और स्कैन किए पन्ने पढ़ना संभव नहीं है (OCR शामिल नहीं है)। मूल दस्तावेज़ से पाठ कॉपी करके यहाँ चिपकाएँ।",
  ],
  "Document truncated to the first {n} characters.": [
    "The document is very long, so we read only the first {n} characters.",
    "दस्तावेज़ बहुत लंबा है, इसलिए केवल पहले {n} अक्षर पढ़े गए।",
  ],
  "Unsupported file type '{ext}'. Use .txt, .md, .pdf or .docx.": [
    "We cannot open '{ext}' files. Use .txt, .md, .pdf or .docx.",
    "'{ext}' फ़ाइलें नहीं खुल सकतीं। .txt, .md, .pdf या .docx इस्तेमाल करें।",
  ],
  "This looks like a binary file, not text.": [
    "This does not look like a text file.",
    "यह टेक्स्ट फ़ाइल नहीं, कोई बाइनरी फ़ाइल लगती है।",
  ],
  "File too large (limit {n} MB).": [
    "This file is too big (limit {n} MB).",
    "फ़ाइल बहुत बड़ी है (सीमा {n} MB)।",
  ],
  "Add a few sentences first: the text is too short to review.": [
    "Add a few more sentences first. The text is too short to check.",
    "पहले कुछ वाक्य जोड़ें: पाठ जाँच के लिए बहुत छोटा है।",
  ],

  // ── review screen: toolbar ────────────────────────────────────────────────────────────────────────
  English: ["=", "अंग्रेज़ी"],
  IN: ["=", "IN"],
  "India lens": ["India view", "भारत का नज़रिया"],
  "India checks": ["=", "भारत संबंधी जाँच"],
  "Legal-BERT": ["=", "Legal-BERT"],
  "Also run Legal-BERT": ["Also use Legal-BERT", "Legal-BERT भी चलाएँ"],
  "Word helper": ["Word guide", "शब्द सहायक"],
  "Document type": ["Type of document", "दस्तावेज़ का प्रकार"],
  "Detect automatically": ["Find out by itself", "अपने-आप पहचानें"],
  "Consumer terms (website, app, membership)": [
    "Customer terms (website, app, membership)",
    "उपभोक्ता की शर्तें (वेबसाइट, ऐप, सदस्यता)",
  ],
  "Business contract (supply, service, job, works)": [
    "Business contract (supply, service, job, building work)",
    "व्यावसायिक अनुबंध (आपूर्ति, सेवा, नौकरी, निर्माण-कार्य)",
  ],
  "Analysed in {s}s · {kind} (chosen by you)": [
    "Checked in {s}s · {kind} (you chose this)",
    "{s} सेकंड में जाँच हुई · {kind} (आपने चुना)",
  ],
  "The document type was a close call. If the flags look odd, choose the type above and check again.":
    [
      "The tool was not sure what kind of document this is. If the flags look strange, pick the type above and check again.",
      "दस्तावेज़ का प्रकार तय करना कठिन था। अगर निशान अजीब लगें, तो ऊपर प्रकार चुनकर फिर जाँचें।",
    ],
  Export: ["Save a copy", "निर्यात"],
  "Checking…": ["=", "जाँच हो रही है…"],
  "Check this text": ["=", "इस पाठ की जाँच करें"],
  Dismiss: ["Hide", "हटाएँ"],
  "Dismiss message": ["Close message", "संदेश हटाएँ"],

  // ── review screen: document panel ─────────────────────────────────────────────────────────────────
  "Document text": ["=", "दस्तावेज़ का पाठ"],
  DOCUMENT: ["=", "दस्तावेज़"],
  "Source wording": ["The exact words", "मूल पाठ"],
  "Upload a document": ["Add a document", "दस्तावेज़ अपलोड करें"],
  "Upload .txt, .pdf or .docx": [
    "Add a .txt, .pdf or .docx file",
    ".txt, .pdf या .docx अपलोड करें",
  ],
  "Fictional sample": ["Made-up sample", "काल्पनिक नमूना"],
  "Your document": ["=", "आपका दस्तावेज़"],
  "Contract text": ["=", "अनुबंध का पाठ"],
  "Analysed on this computer": ["Checked on this computer", "इसी कंप्यूटर पर जाँचा गया"],
  "{n} characters": ["=", "{n} अक्षर"],
  "Have your own text?": ["Want to use your own text?", "अपना पाठ इस्तेमाल करना है?"],
  "Choose a file": ["Pick a file", "फ़ाइल चुनें"],
  ".txt, .pdf or .docx": ["=", ".txt, .pdf या .docx"],
  "Edit the text freely: each quote is re-checked against what is in the box, so a quote you edit away shows as “not found”.":
    [
      "You can change the text. Each quote is checked again against the text in the box. If you change a quote, it shows “not found”.",
      "पाठ को बेझिझक बदलें: हर उद्धरण बॉक्स के पाठ से दोबारा मिलाया जाता है, इसलिए जो उद्धरण आप बदल देंगे वह “नहीं मिला” दिखेगा।",
    ],
  "{name} is loaded.": ["{name} is ready.", "{name} लोड हो गई।"],
  "{name}: {chars} characters": ["=", "{name}: {chars} अक्षर"],
  "{n} page|{n} pages": ["=", "{n} पृष्ठ|{n} पृष्ठ"],
  "Could not read {name}: {why}": [
    "Could not open {name}: {why}",
    "{name} पढ़ी नहीं जा सकी: {why}",
  ],
  "That wording is not in the text box any more, so it cannot be shown.": [
    "Those words are no longer in the text box, so we cannot show them.",
    "वे शब्द अब पाठ-बॉक्स में नहीं हैं, इसलिए दिखाए नहीं जा सकते।",
  ],

  // ── review screen: findings panel ─────────────────────────────────────────────────────────────────
  Findings: ["What was found", "निष्कर्ष"],
  "REVIEW NOTES": ["NOTES", "समीक्षा के नोट"],
  "Worth a closer look": ["Look at these more closely", "ध्यान से देखने लायक"],
  "flag|flags": ["=", "निशान|निशान"],
  "Press “{button}” to review the wording on the left. Each flag shows the exact words, a short reason, and where to read further.":
    [
      "Press “{button}” to check the words on the left. Each flag shows the exact words, a short reason, and where to read more.",
      "बाईं ओर के शब्दों की जाँच के लिए “{button}” दबाएँ। हर निशान में सटीक शब्द, एक छोटा कारण और आगे पढ़ने की जगह दिखती है।",
    ],
  "Reading the document…": ["=", "दस्तावेज़ पढ़ा जा रहा है…"],
  "{n} clause flagged by the models|{n} clauses flagged by the models": [
    "{n} clause flagged by the tools|{n} clauses flagged by the tools",
    "मॉडलों ने {n} खंड पर निशान लगाया|मॉडलों ने {n} खंडों पर निशान लगाया",
  ],
  "plus {n} India rule check|plus {n} India rule checks": [
    "=",
    "साथ में भारत की {n} नियम-जाँच|साथ में भारत की {n} नियम-जाँचें",
  ],
  "A clean result is not a clean bill of health.": [
    "No flags does not mean the contract is safe.",
    "कोई निशान न मिलने का मतलब यह नहीं कि अनुबंध पूरी तरह सुरक्षित है।",
  ],
  "Nothing was flagged. A clean result is not a clean bill of health.": [
    "Nothing was flagged. That does not mean the contract is safe.",
    "कुछ भी चिह्नित नहीं हुआ। इसका मतलब यह नहीं कि अनुबंध पूरी तरह सुरक्षित है।",
  ],
  "At a glance": ["=", "एक नज़र में"],
  "Read these first": ["=", "पहले इन्हें पढ़ें"],
  All: ["=", "सभी"],
  "Show flags by confidence": [
    "Show flags by how sure the tool is",
    "भरोसे के स्तर के अनुसार निशान दिखाएँ",
  ],
  "Text size": ["=", "अक्षरों का आकार"],
  "Smaller text": ["=", "छोटे अक्षर"],
  "Larger text": ["=", "बड़े अक्षर"],
  open: ["still to read", "खुले"],
  reviewed: ["checked", "देखे गए"],
  "for a lawyer": ["=", "वकील के लिए"],
  dismissed: ["hidden", "हटाए गए"],
  "Hide dismissed": ["Do not show hidden flags", "हटाए गए छिपाएँ"],
  "Show dismissed": ["Show hidden flags", "हटाए गए दिखाएँ"],
  "Keyboard shortcuts": ["=", "कीबोर्ड शॉर्टकट"],
  move: ["=", "आगे-पीछे"],
  dismiss: ["hide", "हटाएँ"],

  // ── review screen: bottom bar and footer ──────────────────────────────────────────────────────────
  "Show only where systems agree": [
    "Show only where both tools agree",
    "सिर्फ़ वहीं दिखाएँ जहाँ दोनों प्रणालियाँ सहमत हों",
  ],
  "Needs Legal-BERT switched on, so two systems can be compared": [
    "Turn Legal-BERT on first, so two tools can be compared",
    "पहले Legal-BERT चालू करें, ताकि दो प्रणालियों की तुलना हो सके",
  ],
  "Show only findings where systems agree": [
    "Show only flags where both tools agree",
    "सिर्फ़ वे निशान दिखाएँ जहाँ दोनों प्रणालियाँ सहमत हैं",
  ],
  "Showing clauses both systems flagged (plus rule checks).": [
    "Showing clauses that both tools flagged (and the rule checks).",
    "वे खंड दिख रहे हैं जिन पर दोनों प्रणालियों ने निशान लगाया (और नियम-जाँचें)।",
  ],
  "Both systems will run on the next check.": [
    "Both tools will run next time you check.",
    "अगली जाँच में दोनों प्रणालियाँ चलेंगी।",
  ],
  "Switch Legal-BERT on above to compare.": [
    "Turn Legal-BERT on above to compare.",
    "तुलना के लिए ऊपर Legal-BERT चालू करें।",
  ],
  "Research prototype. Not legal advice.": [
    "A research prototype. Not legal advice.",
    "शोध का प्रोटोटाइप। क़ानूनी सलाह नहीं।",
  ],
  "How this workspace works": ["How this page works", "यह कार्यक्षेत्र कैसे काम करता है"],

  // ── finding card ──────────────────────────────────────────────────────────────────────────────────
  "High confidence": ["Quite sure", "ज़्यादा भरोसा"],
  Likely: ["=", "संभावित"],
  Possible: ["Maybe", "हो सकता है"],
  "Rule check": ["=", "नियम जाँच"],
  "{n} systems agree": ["{n} tools agree", "{n} प्रणालियाँ सहमत"],
  Reviewed: ["Checked", "देख लिया"],
  "Needs a lawyer": ["Ask a lawyer", "वकील से जँचवाएँ"],
  Dismissed: ["Hidden", "हटाया गया"],
  "Liability shifting": ["Cost shifted to you", "ज़िम्मेदारी का बोझ आप पर"],
  "Exit restriction": ["Hard to leave", "बाहर निकलना मुश्किल"],
  "Unilateral power": ["One-sided power", "एकतरफ़ा अधिकार"],
  "Dispute capture": ["Disputes on their terms", "विवाद उनकी शर्तों पर"],
  "Rights transfer": ["Your rights moved", "आपके अधिकार सौंपना"],
  "Obligation expansion": ["More duties for you", "आपकी ज़िम्मेदारियाँ बढ़ना"],
  "In short": ["=", "संक्षेप में"],
  "EXACT WORDS IN THE DOCUMENT": ["THE EXACT WORDS FROM THE DOCUMENT", "दस्तावेज़ के हू-ब-हू शब्द"],
  "Quote verified": ["Quote found in the text", "उद्धरण सत्यापित"],
  "Not found in edited text": ["Not in the text you changed", "बदले हुए पाठ में नहीं मिला"],
  "What it says": ["=", "इसमें क्या लिखा है"],
  "Why it may matter": ["Why it may matter to you", "यह क्यों मायने रख सकता है"],
  "What to check": ["What to look at", "किस बात पर ध्यान दें"],
  "In English": ["=", "अंग्रेज़ी में"],
  "A reading pointer, not a legal verdict": [
    "A hint to read, not a legal decision",
    "पढ़ने का संकेत, क़ानूनी फ़ैसला नहीं",
  ],
  "applies to": ["is for", "किस पर लागू"],
  "may not apply to this kind of document": [
    "may not fit this kind of document",
    "इस तरह के दस्तावेज़ पर शायद लागू न हो",
  ],
  "Elsewhere: ": ["Other places: ", "दूसरी जगहों पर: "],
  "Look at: ": ["=", "देखें: "],
  source: ["=", "स्रोत"],
  "Show in text": ["Find in the text", "पाठ में दिखाएँ"],
  "In plain words": ["=", "सरल शब्दों में"],
  "Marked reviewed": ["Marked as checked", "देख लिया"],
  "Mark as reviewed": ["Mark as checked", "देख लिया चिह्नित करें"],
  "Exact text match": ["Exact words match", "पाठ से हू-ब-हू मेल"],
  Stop: ["=", "रोकें"],
  Listen: ["=", "सुनें"],
  consumer: ["customer", "उपभोक्ता"],
  employee: ["worker", "कर्मचारी"],
  b2b: ["business with business", "व्यवसाय–व्यवसाय"],
  government: ["=", "सरकारी"],

  // ── plain-words panel ─────────────────────────────────────────────────────────────────────────────
  "Reworded by fixed word rules, not by a person: the original wording is what counts.": [
    "Reworded by fixed rules, not by a person. The original words are what count.",
    "निश्चित शब्द-नियमों से दोबारा लिखा गया, किसी व्यक्ति ने नहीं: मूल शब्द ही मान्य हैं।",
  ],
  "Working…": ["=", "काम हो रहा है…"],
  "Original wording": ["The original words", "मूल शब्द"],
  "Nothing to reword: this clause is already in everyday words.": [
    "Nothing to change: this clause already uses everyday words.",
    "बदलने को कुछ नहीं: यह खंड पहले से ही रोज़मर्रा के शब्दों में है।",
  ],
  "The reworded version failed a safety check (a number, a name or a “not” would have changed), so the original wording is kept.":
    [
      "The reworded version failed a safety check (a number, a name or a “not” would have changed), so we kept the original words.",
      "दोबारा लिखा गया रूप सुरक्षा-जाँच में विफल रहा (कोई संख्या, नाम या “नहीं” बदल जाता), इसलिए मूल शब्द ही रखे गए हैं।",
    ],
  "Reading level: school grade {from} ({fromBand}) → grade {to} ({toBand}).": [
    "Reading level: grade {from} ({fromBand}) → grade {to} ({toBand}).",
    "पढ़ने का स्तर: कक्षा {from} ({fromBand}) → कक्षा {to} ({toBand})।",
  ],
  "easy to read": ["=", "पढ़ने में आसान"],
  "fairly plain": ["=", "काफ़ी सरल"],
  "hard to read": ["=", "पढ़ने में कठिन"],
  "very hard to read": ["=", "पढ़ने में बहुत कठिन"],
  "{n} wording change|{n} wording changes": [
    "{n} word swapped|{n} words swapped",
    "{n} शब्द-परिवर्तन|{n} शब्द-परिवर्तन",
  ],
  "Wording that can be read in more than one way": [
    "Words that can be read in more than one way",
    "ऐसे शब्द जिनके एक से ज़्यादा मतलब निकल सकते हैं",
  ],

  // ── translate box ─────────────────────────────────────────────────────────────────────────────────
  Translate: ["=", "अनुवाद करें"],
  "Translate into": ["=", "इस भाषा में अनुवाद"],
  "What to translate": ["=", "क्या अनुवाद करना है"],
  Quote: ["=", "उद्धरण"],
  "Whole clause": ["The whole clause", "पूरा खंड"],
  "Whole clause, in plain words": ["=", "पूरा खंड, सरल शब्दों में"],
  Quality: ["=", "गुणवत्ता"],
  "Better (~{gb} GB)": ["Better quality (~{gb} GB)", "बेहतर (~{gb} GB)"],
  "Light (~{gb} GB)": ["Lighter (~{gb} GB)", "हल्का (~{gb} GB)"],
  "Translating…": ["=", "अनुवाद हो रहा है…"],
  Close: ["=", "बंद करें"],
  "Too long for one translation ({n} characters). Translate the quote instead.": [
    "Too long to translate in one go ({n} characters). Translate the quote instead.",
    "एक बार में अनुवाद के लिए बहुत लंबा ({n} अक्षर)। इसके बजाय उद्धरण का अनुवाद करें।",
  ],
  "Check these numbers against the English:": ["=", "इन संख्याओं को अंग्रेज़ी पाठ से मिलाएँ:"],
  "The model dropped {facts}; it was put back from the original.": [
    "The tool left out {facts}. We added it back from the original.",
    "मॉडल ने {facts} छोड़ दिया; इसे मूल पाठ से वापस जोड़ा गया है।",
  ],
  "Memory is low on this computer, so the smaller model answered. Close some applications and translate again for the better translation.":
    [
      "This computer is low on memory, so the smaller tool translated. Close some programs and translate again for a better translation.",
      "इस कंप्यूटर में मेमोरी कम है, इसलिए छोटे मॉडल ने अनुवाद किया। बेहतर अनुवाद के लिए कुछ ऐप बंद करके दोबारा अनुवाद करें।",
    ],
  "Machine translation": ["Computer translation", "मशीनी अनुवाद"],
  cached: ["saved from before", "पहले से सहेजा हुआ"],
  "the English wording is what the contract says.": [
    "the English words are what the contract really says.",
    "अनुबंध में वही लिखा है जो अंग्रेज़ी में है।",
  ],

  // ── test-the-highlight panel ──────────────────────────────────────────────────────────────────────
  "Plain-word helper — not a legal definition.": [
    "A plain-word guide, not a legal definition.",
    "आसान शब्दों में मतलब — क़ानूनी परिभाषा नहीं।",
  ],
  "Test the highlight": ["Test the highlighted words", "हाइलाइट को परखें"],
  "Does the highlight drive the flag?": [
    "Are the highlighted words why it was flagged?",
    "क्या हाइलाइट किए शब्द ही इस निशान की वजह हैं?",
  ],
  "tests the model, not the contract": [
    "this tests the tool, not the contract",
    "मॉडल को परखता है, अनुबंध को नहीं",
  ],
  "What to test": ["=", "क्या परखना है"],
  "the highlight": ["the highlighted words", "हाइलाइट"],
  "my selection": ["the words I picked", "मेरा चुना हुआ अंश"],
  "Testing…": ["=", "परख हो रही है…"],
  "Run the test": ["Start the test", "परीक्षण चलाएँ"],
  "Tip: select any words inside this clause in the text box to test your own selection.": [
    "Tip: pick some words from this clause in the text box to test your own choice.",
    "सुझाव: अपना चुना हुआ अंश परखने के लिए पाठ-बॉक्स में इस खंड के भीतर कुछ शब्द चुनें।",
  ],
  Scores: ["=", "स्कोर"],
  "Highlight removed": ["Without the highlighted words", "हाइलाइट हटाने पर"],
  "Only the highlight": ["Only the highlighted words", "सिर्फ़ हाइलाइट"],
  "Removing the highlighted words cuts the score by {pct}: the flag depends on this wording.": [
    "Without the highlighted words, the score drops by {pct}. So the flag depends on these words.",
    "हाइलाइट किए शब्द हटाने पर स्कोर {pct} घट जाता है: यानी यह निशान इन्हीं शब्दों पर निर्भर है।",
  ],
  "Removing the highlighted words cuts the score by {pct} and the flag disappears: the flag depends on this wording.":
    [
      "Without the highlighted words, the score drops by {pct} and the flag goes away. So the flag depends on these words.",
      "हाइलाइट किए शब्द हटाने पर स्कोर {pct} घट जाता है और निशान गायब हो जाता है: यानी यह निशान इन्हीं शब्दों पर निर्भर है।",
    ],
  "Removing these words raises the score ({from} → {to}): they pull the model away from this flag.":
    [
      "Without these words, the score goes up ({from} → {to}). These words push the tool away from this flag.",
      "इन शब्दों को हटाने पर स्कोर बढ़ जाता है ({from} → {to}): ये शब्द मॉडल को इस निशान से दूर ले जाते हैं।",
    ],
  "Removing the highlighted words barely changes the score: the model is leaning on other words. Treat this highlight as a hint, not as the model’s reason.":
    [
      "Taking out the highlighted words hardly changes the score. The tool is using other words. Treat the highlight as a hint, not as the real reason.",
      "हाइलाइट किए शब्द हटाने से स्कोर लगभग नहीं बदलता: मॉडल दूसरे शब्दों पर टिका है। इस हाइलाइट को सिर्फ़ एक संकेत समझें, मॉडल की असली वजह नहीं।",
    ],
  "The highlight alone is nearly enough to trigger the flag.": [
    "The highlighted words alone almost trigger the flag.",
    "सिर्फ़ हाइलाइट किए शब्द ही निशान लगाने के लिए लगभग काफ़ी हैं।",
  ],
  "The highlight alone is not enough: context matters.": [
    "The highlighted words alone are not enough. The words around them matter too.",
    "सिर्फ़ हाइलाइट किए शब्द काफ़ी नहीं हैं: आसपास के शब्द भी मायने रखते हैं।",
  ],
  "The black tick on each bar is the model’s decision threshold.": [
    "The black mark on each bar shows where the tool decides to flag.",
    "हर पट्टी पर काला निशान वह सीमा है जहाँ मॉडल निशान लगाने का फ़ैसला करता है।",
  ],
  "{label}: {value}, threshold {threshold}": [
    "{label}: {value}, flag line {threshold}",
    "{label}: {value}, सीमा {threshold}",
  ],

  // ── export file (Markdown) ────────────────────────────────────────────────────────────────────────
  "Analyse the text first, then export.": [
    "Check the text first, then save a copy.",
    "पहले पाठ की जाँच करें, फिर निर्यात करें।",
  ],
  "Clause Risk Lab — review": ["Clause Risk Lab — my review", "Clause Risk Lab — समीक्षा"],
  "Not legal advice. These are pointers to read, not statements about whether a clause is lawful or enforceable.":
    [
      "This is not legal advice. These are hints for you to read. They do not say if a clause is legal or can be enforced.",
      "यह क़ानूनी सलाह नहीं है। ये पढ़ने के संकेत हैं, इनसे यह तय नहीं होता कि कोई खंड वैध है या लागू कराया जा सकता है।",
    ],
  "Explanations are in {language}: hand-written wording, not reviewed by a lawyer. Quotes are the original text.":
    [
      "The explanations are in {language}. People wrote them by hand and no lawyer has checked them. The quotes are the original text.",
      "स्पष्टीकरण {language} में हैं: ये हाथ से लिखे गए हैं और किसी वकील ने इन्हें जाँचा नहीं है। उद्धरण मूल पाठ हैं।",
    ],
  "{n} flag was dismissed by the reader and is left out of this export.|{n} flags were dismissed by the reader and are left out of this export.":
    [
      "You hid {n} flag, so it is left out of this copy.|You hid {n} flags, so they are left out of this copy.",
      "{n} निशान आपने हटा दिया, इसलिए वह इस निर्यात में शामिल नहीं है।|{n} निशान आपने हटा दिए, इसलिए वे इस निर्यात में शामिल नहीं हैं।",
    ],
  "Markdown review downloaded.": [
    "Your review was saved as a file.",
    "समीक्षा फ़ाइल के रूप में सहेज ली गई।",
  ],

  // ── shell: sidebar, top bar, errors ───────────────────────────────────────────────────────────────
  "Clause Risk Lab": ["=", "Clause Risk Lab"],
  "Grounded contract review": [
    "Contract review based on the exact words",
    "मूल शब्दों पर आधारित अनुबंध-समीक्षा",
  ],
  "Close navigation": ["Close the menu", "मेनू बंद करें"],
  "Open navigation": ["Open the menu", "मेनू खोलें"],
  WORKSPACE: ["=", "कार्यक्षेत्र"],
  "Main navigation": ["Main menu", "मुख्य मेनू"],
  "Your wording stays yours.": ["Your text stays yours.", "आपका लिखा आपका ही रहता है।"],
  "Analysed on this computer; never sent to a third party.": [
    "Checked on this computer. Never sent to anyone else.",
    "इसी कंप्यूटर पर जाँचा जाता है; किसी तीसरे पक्ष को नहीं भेजा जाता।",
  ],
  "Local analysis connected": [
    "Checker on this computer is connected",
    "स्थानीय जाँच जुड़ी हुई है",
  ],
  Workspace: ["=", "कार्यक्षेत्र"],
  "Display language": ["Language", "प्रदर्शन की भाषा"],
  "Help & method": ["Help and how it works", "सहायता और कार्यविधि"],
  Review: ["Check a contract", "समीक्षा"],
  Results: ["=", "परिणाम"],
  "Indian sample": ["Indian documents", "भारतीय नमूना"],
  "Faithfulness study": ["Explanation study", "विश्वसनीयता अध्ययन"],
  Method: ["How it works", "कार्यविधि"],
  "These annotation screens are tools for the research team and are in English only.": [
    "These labelling screens are for the research team. They are in English only.",
    "ये लेबल लगाने की स्क्रीन शोध-दल के औज़ार हैं और केवल अंग्रेज़ी में हैं।",
  ],
  "Page not found": ["=", "पृष्ठ नहीं मिला"],
  "The page you’re looking for doesn’t exist or has been moved.": [
    "We cannot find this page. It may have moved.",
    "आप जो पृष्ठ ढूँढ़ रहे हैं वह मौजूद नहीं है या कहीं और चला गया है।",
  ],
  "Go home": ["=", "मुख्य पृष्ठ पर जाएँ"],
  "This page didn’t load": ["This page did not open", "यह पृष्ठ खुल नहीं सका"],
  "Something went wrong on our end. You can try refreshing or head back home.": [
    "Something went wrong on our side. Try refreshing the page or go back home.",
    "हमारी ओर से कुछ गड़बड़ हो गई। पृष्ठ ताज़ा करके देखें या मुख्य पृष्ठ पर लौट जाएँ।",
  ],
  "Try again": ["=", "फिर कोशिश करें"],

  // ── research pages: headings ──────────────────────────────────────────────────────────────────────
  "RESEARCH SNAPSHOT": ["=", "शोध की झलक"],
  "What the evaluations show.": ["What the tests show.", "मूल्यांकन क्या दिखाते हैं।"],
  "A transparent overview of reported model results, evidence quality, and work still to be done.":
    [
      "A clear look at the saved results, how good the evidence is, and what work is still left.",
      "दर्ज मॉडल-परिणामों, सबूत की गुणवत्ता और बाक़ी काम का पारदर्शी सार।",
    ],
  "INDIA-FOCUSED EVALUATION": ["=", "भारत-केंद्रित मूल्यांकन"],
  "Label Indian documents.": ["=", "भारतीय दस्तावेज़ों पर लेबल लगाएँ।"],
  "Prepare Indian contract samples and measure how well systems trained on US and EU text handle them.":
    [
      "Get Indian contract samples ready and measure how well tools trained on US and European text handle them.",
      "भारतीय अनुबंधों के नमूने तैयार करें और मापें कि अमेरिकी और यूरोपीय पाठ पर प्रशिक्षित प्रणालियाँ उन्हें कितना सँभाल पाती हैं।",
    ],
  "HUMAN REVIEW STUDY": ["=", "मानव-समीक्षा अध्ययन"],
  "Do explanations follow the words?": ["=", "क्या स्पष्टीकरण शब्दों से मेल खाते हैं?"],
  "A blinded study of whether plain-language reasons are supported by the exact quoted clause.": [
    "A study (with names hidden) of whether the easy-words reasons are backed up by the exact clause quoted.",
    "एक अंध-अध्ययन कि सरल भाषा में दिए कारणों को उद्धृत खंड के सटीक शब्दों का समर्थन मिलता है या नहीं।",
  ],
  "ABOUT THIS RESEARCH": ["=", "इस शोध के बारे में"],
  "How to read this work.": ["=", "इस काम को कैसे पढ़ें।"],
  "The numbers describe a research prototype—not legal advice, a prediction of legal outcomes, or a guarantee.":
    [
      "The numbers describe a research prototype. They are not legal advice, they do not predict what a court will do, and they are not a promise.",
      "ये आँकड़े एक शोध-प्रोटोटाइप का वर्णन करते हैं—क़ानूनी सलाह, क़ानूनी नतीजों की भविष्यवाणी या किसी गारंटी का नहीं।",
    ],

  // ── research pages: results ───────────────────────────────────────────────────────────────────────
  "Reported research results": ["Saved research results", "दर्ज किए गए शोध-परिणाम"],
  "These are the project’s saved offline evaluation figures, not a live analysis of your contract.":
    [
      "These numbers were measured earlier and saved. They are not a check of your contract.",
      "ये परियोजना के पहले से मापे और सहेजे गए आँकड़े हैं, आपके अनुबंध की ताज़ा जाँच नहीं।",
    ],
  RESEARCH: ["=", "शोध"],
  "Unfair-ToS · TF-IDF": ["=", "Unfair-ToS · TF-IDF"],
  "Unfair-ToS · Legal-BERT": ["=", "Unfair-ToS · Legal-BERT"],
  "Macro-F1 · test set": ["Macro-F1 score · test data", "Macro-F1 · परीक्षण-समूह"],
  "TF-IDF exact highlights": ["TF-IDF’s exact highlights", "TF-IDF के सटीक हाइलाइट"],
  "Integrated Gradients": ["=", "Integrated Gradients"],
  "Attention rollout": ["=", "Attention rollout"],
  Best: ["=", "सबसे अच्छा"],
  Next: ["Second", "उसके बाद"],
  "At random": ["Same as guessing", "अंदाज़े जितना"],
  "Difference between models": ["How the two tools differ", "दोनों मॉडलों का अंतर"],
  "Statistically significant": ["A real difference (not by chance)", "सांख्यिकीय रूप से सार्थक"],
  "Not statistically significant": ["Could be just chance", "सांख्यिकीय रूप से सार्थक नहीं"],
  "Results table unavailable": [
    "The results table is not available",
    "परिणाम-तालिका उपलब्ध नहीं है",
  ],
  "HIGHLIGHT QUALITY": ["HOW GOOD THE HIGHLIGHTS ARE", "हाइलाइट की गुणवत्ता"],
  "Finding the words behind a flag": ["=", "निशान के पीछे के शब्द ढूँढ़ना"],
  "In the evaluated Unfair-ToS test set, TF-IDF’s exact word highlights performed better than Integrated Gradients. Attention-rollout highlights were no better than random.":
    [
      "In our test of unfair terms, TF-IDF’s highlighted words were better than the Integrated Gradients method. Highlights from attention rollout were no better than random guessing.",
      "Unfair-ToS परीक्षण-समूह में TF-IDF के हाइलाइट किए शब्द Integrated Gradients से बेहतर रहे। Attention-rollout के हाइलाइट अंदाज़े से बेहतर नहीं थे।",
    ],
  "A highlighted phrase can help locate evidence; it cannot establish what a court would decide.": [
    "A highlighted phrase helps you find the evidence. It cannot tell you what a court would decide.",
    "हाइलाइट किया गया अंश सबूत ढूँढ़ने में मदद करता है; इससे यह तय नहीं होता कि अदालत क्या फ़ैसला देगी।",
  ],
  "WHAT IS STILL MISSING": ["=", "जो अभी बाक़ी है"],
  "Some results aren’t available yet": [
    "Some results are not ready yet",
    "कुछ परिणाम अभी उपलब्ध नहीं हैं",
  ],
  "Several research tasks need to be completed before those findings can be reported.": [
    "Some research tasks must be finished before we can report these results.",
    "इन निष्कर्षों को बताने से पहले कुछ शोध-कार्य पूरे करने होंगे।",
  ],
  "Indian sample annotations": ["Labels on the Indian documents", "भारतीय नमूने पर लगे लेबल"],
  Unavailable: ["Not available", "उपलब्ध नहीं"],
  "Not started": ["=", "शुरू नहीं हुआ"],
  "{n} of {total} documents": ["=", "{total} में से {n} दस्तावेज़"],
  "Human study codebook": ["Rules for the human study", "मानव-अध्ययन की कोडबुक"],
  "Modified after freeze": ["Changed after it was locked", "बंद करने के बाद बदला गया"],
  Frozen: ["Locked", "फ़्रीज़ किया गया"],
  "Not frozen": ["Not locked yet", "अभी फ़्रीज़ नहीं हुआ"],
  "Blinded study sample": ["Study sample (labels hidden)", "अध्ययन का नमूना (नाम छिपे हुए)"],
  Drawn: ["Picked", "चुना जा चुका"],
  "Not drawn": ["Not picked yet", "अभी नहीं चुना गया"],

  "Legal pointers": ["Law pointers", "क़ानूनी संकेत"],
  "{n} legal pointer|{n} legal pointers": [
    "{n} law pointer|{n} law pointers",
    "{n} क़ानूनी संकेत|{n} क़ानूनी संकेत",
  ],
  "All checked": ["=", "सब जाँचे जा चुके"],
  "To verify": ["Still to check", "सत्यापन बाक़ी"],
  "OFFLINE TRANSLATION": ["TRANSLATION ON THIS COMPUTER", "ऑफ़लाइन अनुवाद"],
  "Translating quotes on this computer": ["=", "इसी कंप्यूटर पर उद्धरणों का अनुवाद"],
  "Against the author’s own Hindi on 153 sentence pairs, the larger model (NLLB-200) scored chrF 43.4 and the small model 33.5. Every result is checked for changed numbers, and the English wording is what counts.":
    [
      "We compared with the author’s own Hindi on 153 sentences. The bigger tool (NLLB-200) scored 43.4 and the small one 33.5 (chrF). Every result is checked for changed numbers. The English wording is what counts.",
      "लेखक के अपने हिन्दी पाठ के 153 वाक्य-जोड़ों पर बड़े मॉडल (NLLB-200) को chrF 43.4 और छोटे मॉडल को 33.5 अंक मिले। हर नतीजे में बदली हुई संख्याएँ जाँची जाती हैं, और अंग्रेज़ी पाठ ही मान्य है।",
    ],
  "ALSO REPORTED": ["OTHER NUMBERS", "अन्य आँकड़े भी"],
  "Other figures": ["More numbers", "अन्य आँकड़े"],
  "CUAD unit-level macro AUPRC for TF-IDF: {value}. Cross-dataset transfer was evaluated for TF-IDF only.":
    [
      "CUAD score (macro AUPRC) for TF-IDF: {value}. We tested how well it carries over to other data for TF-IDF only.",
      "TF-IDF के लिए CUAD यूनिट-स्तर का macro AUPRC: {value}। एक डेटासेट से दूसरे पर प्रदर्शन की जाँच सिर्फ़ TF-IDF के लिए की गई।",
    ],

  // ── research pages: Indian sample, study, method ──────────────────────────────────────────────────
  "INDIA-SPECIFIC CUES": ["THINGS WE LOOK FOR IN INDIA", "भारत-विशेष संकेत"],
  "What the rules look for": ["=", "नियम किन बातों को ढूँढ़ते हैं"],
  "Twelve rule-based cues use matching source text rather than a generated explanation.": [
    "Twelve rule-based checks match the exact words. They do not write an explanation of their own.",
    "बारह नियम-आधारित संकेत मूल पाठ से मेल खाते शब्द दिखाते हैं; वे कोई अपना बनाया स्पष्टीकरण नहीं देते।",
  ],
  "Governing law": ["Which law applies", "लागू क़ानून"],
  "Named courts": ["Courts named in the contract", "नामित अदालतें"],
  "Arbitration seat": ["Where arbitration happens", "मध्यस्थता का स्थान"],
  "Arbitrator appointment": ["Who picks the arbitrator", "मध्यस्थ की नियुक्ति"],
  "Stamp duty": ["=", "स्टाम्प शुल्क"],
  GST: ["=", "GST"],
  Indemnity: ["Paying for the other side’s losses", "क्षतिपूर्ति"],
  "Force majeure": ["Events nobody controls (force majeure)", "अप्रत्याशित घटना (force majeure)"],
  "Delay penalties": ["Fines for being late", "देरी पर जुर्माना"],
  "Indian statutes": ["Indian laws", "भारतीय क़ानून"],
  "READING POINTERS": ["WHERE TO READ MORE", "पढ़ने के संकेत"],
  "Curated context—not a verdict": [
    "Chosen background, not a decision",
    "चुना हुआ संदर्भ—फ़ैसला नहीं",
  ],
  "{n} Indian-law pointers are included. Each describes who it may apply to, what to check, and how well its source is supported; {open} are still marked to verify.":
    [
      "{n} pointers about Indian law are included. Each says who it may be for, what to check, and how well its source is backed up. {open} are still waiting to be checked.",
      "{n} भारतीय-क़ानून संकेत शामिल हैं। हर संकेत बताता है कि वह किस पर लागू हो सकता है, क्या जाँचना है और उसका स्रोत कितना पुख़्ता है; {open} अभी सत्यापन के लिए बाक़ी हैं।",
    ],
  "Indian-law pointers are included. Each describes who it may apply to, what to check, and how well its source is supported.":
    [
      "Pointers about Indian law are included. Each says who it may be for, what to check, and how well its source is backed up.",
      "भारतीय-क़ानून संकेत शामिल हैं। हर संकेत बताता है कि वह किस पर लागू हो सकता है, क्या जाँचना है और उसका स्रोत कितना पुख़्ता है।",
    ],
  "Contract Act · Sections 27, 28, 74": ["=", "भारतीय संविदा अधिनियम · धाराएँ 27, 28, 74"],
  "Partly verified": ["Partly checked", "आंशिक रूप से सत्यापित"],
  "Consumer Protection Act": ["=", "उपभोक्ता संरक्षण अधिनियम"],
  "Arbitration Act": ["=", "मध्यस्थता अधिनियम (Arbitration Act)"],
  "DPDP Act · stamp duty · Article 299": ["=", "DPDP अधिनियम · स्टाम्प शुल्क · अनुच्छेद 299"],
  "50 MAIN ITEMS": ["=", "50 मुख्य मद"],
  "Balanced across two systems": [
    "Shared evenly between two tools",
    "दो प्रणालियों में बराबर बँटा हुआ",
  ],
  "25 TF-IDF items and 25 Legal-BERT items, sampled from a candidate pool after the protocol is finalized.":
    [
      "25 items from TF-IDF and 25 from Legal-BERT, picked from a pool after the rules of the study are fixed.",
      "TF-IDF के 25 और Legal-BERT के 25 मद, अध्ययन-प्रोटोकॉल तय होने के बाद उम्मीदवार-समूह में से चुने गए।",
    ],
  "13 true positives per system": ["13 correct flags for each tool", "हर प्रणाली के 13 सही निशान"],
  "8 false positives per system": ["8 wrong flags for each tool", "हर प्रणाली के 8 ग़लत निशान"],
  "4 rare-label items per system": [
    "4 items with rare labels for each tool",
    "हर प्रणाली के 4 दुर्लभ-लेबल वाले मद",
  ],
  ANALYSIS: ["=", "विश्लेषण"],
  "Compare human and automatic ratings": [
    "Compare what people and the tools say",
    "मानव और स्वचालित रेटिंग की तुलना",
  ],
  "Agreement, adjudication, and an unblinded review of how human judgments correlate with automatic faithfulness scores.":
    [
      "How much people agree, how disagreements are settled, and how people’s ratings compare with the tools’ automatic scores (after the labels are revealed).",
      "सहमति, मतभेद के निपटारे, और मानव-निर्णय स्वचालित विश्वसनीयता-अंकों से कैसे मेल खाते हैं इसकी (नाम खोलने के बाद की) जाँच।",
    ],
  "A RESEARCH PROTOTYPE": ["=", "शोध का एक प्रोटोटाइप"],
  "A useful question; not a legal answer.": [
    "A useful question, not a legal answer.",
    "एक काम का सवाल; क़ानूनी जवाब नहीं।",
  ],
  "Clause Risk Lab explores whether a plain-language reason actually follows from the quoted words. It cannot decide if a clause is lawful, fair, or enforceable.":
    [
      "Clause Risk Lab asks: does a plain-language reason really follow from the words quoted? It cannot decide if a clause is legal, fair, or can be enforced.",
      "Clause Risk Lab यह परखता है कि सरल भाषा में दिया गया कारण उद्धृत शब्दों से सचमुच निकलता है या नहीं। यह तय नहीं कर सकता कि कोई खंड वैध, उचित या लागू कराने योग्य है।",
    ],
  "WHAT A FLAG SHOWS": ["=", "निशान क्या दिखाता है"],
  "The exact words": ["=", "हू-ब-हू शब्द"],
  "A quote from the document, checked in your browser against the text in the box.": [
    "A quote from the document. Your browser checks it against the text in the box.",
    "दस्तावेज़ से लिया उद्धरण, जिसे आपके ब्राउज़र में बॉक्स के पाठ से मिलाया जाता है।",
  ],
  "Why they may matter": ["Why they may matter to you", "ये क्यों मायने रख सकते हैं"],
  "A short, cautious explanation tied to what the quote says.": [
    "A short, careful explanation based on what the quote says.",
    "उद्धरण में जो लिखा है उसी पर आधारित छोटा, सावधान स्पष्टीकरण।",
  ],
  "Where to read further": ["Where to read more", "आगे कहाँ पढ़ें"],
  "Indian-law pointers for research—not conclusions about your rights.": [
    "Pointers about Indian law for research. They do not say what your rights are.",
    "शोध के लिए भारतीय-क़ानून संकेत—आपके अधिकारों के बारे में कोई निष्कर्ष नहीं।",
  ],
  "WHAT THE NUMBERS MEAN": ["=", "आँकड़ों का मतलब"],
  "Accuracy is only one part.": ["Being right is only one part.", "सटीकता सिर्फ़ एक हिस्सा है।"],
  "Macro-F1 summarizes performance across labels. AUPRC measures precision against recall. Calibration estimates whether confidence scores align with observed outcomes.":
    [
      "Macro-F1 is one score for how well the tool does across all clause types. AUPRC shows how well it balances finding real problems against false alarms. Calibration checks whether a high confidence really means it is usually right.",
      "Macro-F1 सभी लेबलों पर प्रदर्शन का सार है। AUPRC बताता है कि सटीकता और पकड़ (precision बनाम recall) के बीच संतुलन कैसा है। Calibration यह आँकता है कि भरोसे के अंक असल नतीजों से मेल खाते हैं या नहीं।",
    ],
  "Uncertainty ranges use document-level resampling. Paired comparisons include a correction for multiple tests. Faithfulness checks compare matched evidence lengths against a random control.":
    [
      "Ranges of doubt are worked out by re-sampling whole documents. When we compare tools, we correct for running many tests. Faithfulness checks compare the evidence with random words of the same length.",
      "अनिश्चितता की सीमाएँ पूरे दस्तावेज़ों को दोबारा चुनकर निकाली जाती हैं। तुलनाओं में कई परीक्षणों का सुधार शामिल है। विश्वसनीयता की जाँच में बराबर लंबाई के सबूत की तुलना यादृच्छिक शब्दों से की जाती है।",
    ],
  "Limitations to keep in view": ["Things to keep in mind", "ध्यान रखने योग्य सीमाएँ"],
  "Evaluated on specific public datasets; Indian examples are not annotated yet. Hindi and simple-language wording has not been reviewed by a lawyer. The English wording is what counts. Nothing here replaces advice from a qualified professional.":
    [
      "Tested only on certain public datasets. Indian examples are not labelled yet. No lawyer has checked the Hindi and Simple English wording. The English words are what count. Nothing here replaces advice from a qualified professional.",
      "केवल कुछ चुने सार्वजनिक डेटासेट पर परखा गया; भारतीय उदाहरणों पर अभी लेबल नहीं लगे हैं। हिन्दी और सरल अंग्रेज़ी के शब्दों को किसी वकील ने नहीं जाँचा है। अंग्रेज़ी पाठ ही मान्य है। यहाँ की कोई भी बात योग्य पेशेवर की सलाह की जगह नहीं लेती।",
    ],
  "A college research project focused on grounded explanations and contract wording.": [
    "A college research project about explanations that stick to the exact words of a contract.",
    "एक कॉलेज शोध-परियोजना, जो अनुबंध के मूल शब्दों पर टिके स्पष्टीकरणों पर केंद्रित है।",
  ],
  "Research prototype": ["=", "शोध प्रोटोटाइप"],
};

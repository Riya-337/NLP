/**
 * The wording of the two research pages ("Indian documents" and "Explanation study"), in Simple English and Hindi.
 * Same format and rules as messages.ts: the key IS the English sentence, "=" means "same as the English".
 *
 * These pages are the hardest to read, so Simple English is written for someone who has never seen the study:
 *  - "annotator" is "person", "label" is "mark", "span" is "highlighted words", "pilot" is "practice round";
 *  - α and κ are called the "agreement score" and a confidence interval is a "likely range";
 *  - "freeze the codebook" is explained as "lock the rules" every time it appears.
 */
export const RESEARCH_MESSAGES: Record<string, readonly [simple: string, hi: string]> = {
  // ── page headings (shown above the two pages) ─────────────────────────────────────────────────────
  "TEST ON INDIAN DOCUMENTS": ["=", "भारतीय दस्तावेज़ों पर परीक्षण"],
  "Test the checker on Indian documents.": [
    "See how well the checker works on Indian documents.",
    "देखें कि जाँचकर्ता भारतीय दस्तावेज़ों पर कितना अच्छा काम करता है।",
  ],
  "Mark real Indian documents by hand, so the app can measure how well its checker works on them.":
    [
      "You mark real Indian documents by hand. The app then measures how well its checker works on them.",
      "असली भारतीय दस्तावेज़ों पर हाथ से निशान लगाएँ, ताकि ऐप माप सके कि उसका जाँचकर्ता उन पर कितना अच्छा काम करता है।",
    ],
  "RATING STUDY": ["=", "रेटिंग अध्ययन"],
  "Do the reasons follow the words?": ["=", "क्या कारण शब्दों से निकलते हैं?"],
  "A small study: two people rate whether each plain-language reason really follows from the exact words of the clause, without knowing which tool wrote it.":
    [
      "A small study. Two people rate whether each easy-words reason really follows from the exact words of the clause. They do not know which tool wrote the reason.",
      "एक छोटा अध्ययन: दो लोग परखते हैं कि सरल भाषा में दिया हर कारण खंड के सटीक शब्दों से सचमुच निकलता है या नहीं, यह जाने बिना कि कारण किस टूल ने लिखा।",
    ],

  // ── shared by both pages ──────────────────────────────────────────────────────────────────────────
  "What is this page for?": ["=", "यह पेज किस काम का है?"],
  "Loading…": ["=", "लोड हो रहा है…"],
  "You are": ["=", "आप हैं"],
  Annotator: ["Person", "व्यक्ति"],
  "Annotator 1": ["Person 1", "व्यक्ति 1"],
  "Annotator 2": ["Person 2", "व्यक्ति 2"],
  "Annotator 1:": ["Person 1:", "व्यक्ति 1:"],
  "Annotator 2:": ["Person 2:", "व्यक्ति 2:"],
  Yes: ["=", "हाँ"],
  No: ["=", "नहीं"],
  Other: ["=", "अन्य"],
  Name: ["=", "नाम"],
  Cancel: ["=", "रद्द करें"],
  Label: ["Type", "प्रकार"],
  Enter: ["=", "Enter"],
  next: ["=", "अगला"],
  previous: ["=", "पिछला"],
  "Not yet": ["=", "अभी नहीं"],
  Status: ["=", "स्थिति"],
  System: ["Tool", "टूल"],
  "Consumer ToS": ["Terms of an app or website", "ऐप या वेबसाइट की शर्तें"],
  "Government contract": ["=", "सरकारी अनुबंध"],
  "Other contract": ["Another kind of contract", "अन्य अनुबंध"],

  // ── Indian documents page ─────────────────────────────────────────────────────────────────────────
  "Could not load the Indian sample:": [
    "Could not open the Indian documents page:",
    "भारतीय नमूने का पेज नहीं खुल सका:",
  ],
  "This page is not for checking your own contract. For that, use the Review page.": [
    "This page does not check your own contract. To check your own contract, use the “Check a contract” page.",
    "यह पेज आपके अपने अनुबंध की जाँच के लिए नहीं है। उसके लिए “समीक्षा” पेज इस्तेमाल करें।",
  ],
  "It is for making a small answer key. You read real Indian documents, such as the terms of an online shop or app, or a government contract (CPWD, MoRTH, GeM), and mark the sentences that contain one of eight kinds of unfair term.":
    [
      "It is for making a small answer key. You read real Indian documents, for example the terms of an online shop or app, or a government contract (CPWD, MoRTH, GeM). You mark each sentence that has one of eight kinds of unfair term.",
      "यह एक छोटी उत्तर-कुंजी बनाने के लिए है। आप असली भारतीय दस्तावेज़ पढ़ते हैं, जैसे किसी ऑनलाइन दुकान या ऐप की शर्तें, या सरकारी अनुबंध (CPWD, MoRTH, GeM), और जिन वाक्यों में आठ तरह की अनुचित शर्तों में से कोई एक हो, उन्हें चिह्नित करते हैं।",
    ],
  "Aim for about {docs} documents. A second person marks {second} of them, to see whether two people agree.":
    [
      "Aim for about {docs} documents. A second person marks {second} of them, so we can see whether two people agree.",
      "लगभग {docs} दस्तावेज़ों का लक्ष्य रखें। उनमें से {second} को दूसरा व्यक्ति भी चिह्नित करता है, ताकि पता चले कि दो लोग एक-दूसरे से सहमत हैं या नहीं।",
    ],
  "{done} / {total} documents": ["{done} of {total} documents", "{total} में से {done} दस्तावेज़"],
  "Add a document": ["=", "दस्तावेज़ जोड़ें"],
  "Export labelled units": ["Save the marked sentences", "चिह्नित वाक्य निर्यात करें"],
  Documents: ["=", "दस्तावेज़"],
  "No documents yet": ["=", "अभी कोई दस्तावेज़ नहीं"],
  "Add a document: paste its text, say what kind it is, and give the source URL and date. Use the real, current text from the company or ministry website.":
    [
      "Add a document: paste its text, say what kind it is, and give the web address and date. Use the real, current text from the company’s or ministry’s website.",
      "दस्तावेज़ जोड़ें: उसका पाठ चिपकाएँ, बताएँ कि वह किस तरह का है, और स्रोत का वेब पता और तारीख़ दें। कंपनी या मंत्रालय की वेबसाइट से असली, ताज़ा पाठ लें।",
    ],
  "Remove {name}": ["=", "{name} हटाएँ"],
  "Remove this document?": ["=", "यह दस्तावेज़ हटाएँ?"],
  "This removes “{name}” and every mark made on it, by both people. You cannot undo this. Nothing else is affected.":
    [
      "This removes “{name}” and all the marks that both people made on it. You cannot undo this. Nothing else changes.",
      "इससे “{name}” और उस पर दोनों व्यक्तियों के सभी निशान हट जाएँगे। इसे वापस नहीं किया जा सकता। और कुछ नहीं बदलता।",
    ],
  "Keep it": ["=", "रहने दें"],
  "Yes, remove it": ["=", "हाँ, हटाएँ"],
  "the study items have already been picked using the Indian documents, so a document can no longer be removed":
    [
      "The study items have already been picked using the Indian documents, so a document can no longer be removed.",
      "अध्ययन के आइटम भारतीय दस्तावेज़ों से चुने जा चुके हैं, इसलिए अब कोई दस्तावेज़ हटाया नहीं जा सकता।",
    ],
  "non-Indian": ["not Indian", "गैर-भारतीय"],
  "no date": ["=", "तारीख़ नहीं"],
  "{n} unit|{n} units": ["{n} sentence|{n} sentences", "{n} वाक्य|{n} वाक्य"],
  A1: ["P1", "व्य1"],
  A2: ["P2", "व्य2"],
  "Annotator 1 on {name}": ["Person 1 on {name}", "{name} पर व्यक्ति 1"],
  "Annotator 2 on {name}": ["Person 2 on {name}", "{name} पर व्यक्ति 2"],
  "Label sentences": ["Mark the sentences", "वाक्य चिह्नित करें"],
  "Label counts (annotator 1)": [
    "How many sentences of each type (Person 1)",
    "हर प्रकार के कितने वाक्य (व्यक्ति 1)",
  ],
  "{n} units labelled. Rare types need enough positives to be evaluated: keep going until each has at least a handful.":
    [
      "{n} sentences marked so far. Each type needs a few examples before it can be tested, so keep going until every type has a few.",
      "अब तक {n} वाक्य चिह्नित हुए। हर प्रकार को परखने के लिए कुछ उदाहरण चाहिए, इसलिए तब तक जारी रखें जब तक हर प्रकार के कुछ उदाहरण न हो जाएँ।",
    ],
  "Agreement between the two annotators": [
    "Do the two people agree?",
    "क्या दोनों व्यक्ति एकमत हैं?",
  ],
  "Any-unfair κ =": [
    "Agreement on “unfair or fair” (1 = full agreement, 0 = no better than chance):",
    "“अनुचित या उचित” पर सहमति (1 = पूरी सहमति, 0 = संयोग जितनी):",
  ],
  "{units} units, {n} document|{units} units, {n} documents": [
    "{units} sentences, {n} document|{units} sentences, {n} documents",
    "{units} वाक्य, {n} दस्तावेज़|{units} वाक्य, {n} दस्तावेज़",
  ],
  κ: ["Score", "अंक"],
  "positives A1 / A2": ["marked by P1 / P2", "चिह्नित: व्य1 / व्य2"],
  "Appears once both annotators have labelled the same units ({n} so far).": [
    "This shows up when both people have marked the same sentences ({n} so far).",
    "यह तब दिखता है जब दोनों व्यक्ति वही वाक्य चिह्नित कर लें (अब तक {n})।",
  ],
  "e.g. a food-delivery app’s Terms of Use, or CPWD GCC 2023": [
    "for example: a food-delivery app’s Terms of Use, or CPWD GCC 2023",
    "जैसे: किसी फ़ूड-डिलीवरी ऐप की उपयोग की शर्तें, या CPWD GCC 2023",
  ],
  "Published or last updated": [
    "Date published or last changed",
    "प्रकाशन या अंतिम बदलाव की तारीख़",
  ],
  "Source URL": ["Web address (URL)", "स्रोत का वेब पता (URL)"],
  Kind: ["Kind of document", "दस्तावेज़ का प्रकार"],
  "Document kind": ["Kind of document", "दस्तावेज़ का प्रकार"],
  "Operates in": ["Used in", "कहाँ लागू"],
  Region: ["=", "क्षेत्र"],
  India: ["=", "भारत"],
  Elsewhere: ["Another country", "अन्य देश"],
  "Full text": ["The whole text", "पूरा पाठ"],
  "Paste the whole document as published. It should not be one of the 50 services in the public Unfair-ToS set, and should not be edited or summarised.":
    [
      "Paste the whole document exactly as published. Do not edit or shorten it. It should not be one of the 50 services in the public Unfair-ToS set.",
      "पूरा दस्तावेज़ ठीक वैसा ही चिपकाएँ जैसा प्रकाशित है। उसे न बदलें, न छोटा करें। यह सार्वजनिक Unfair-ToS सेट की 50 सेवाओं में से कोई न हो।",
    ],
  "Adding…": ["=", "जोड़ा जा रहा है…"],
  "Add and segment": ["Add and split into sentences", "जोड़ें और वाक्यों में बाँटें"],
  "{n} of at least 500 characters.": ["=", "कम से कम 500 अक्षरों में से {n}।"],
  "The text is segmented the same way as everywhere else; offsets are exact.": [
    "The text is split into sentences the same way as everywhere else in the app.",
    "पाठ को उसी तरह वाक्यों में बाँटा जाता है जैसे ऐप में हर जगह।",
  ],
  "Not saved: {why}": ["=", "सहेजा नहीं गया: {why}"],
  "{done} / {total} units labelled": [
    "{done} of {total} sentences marked",
    "{total} में से {done} वाक्य चिह्नित",
  ],
  "Units labelled": ["Sentences marked", "चिह्नित वाक्य"],
  Categories: ["Types of unfair term", "अनुचित शर्तों के प्रकार"],
  "What it can look like:": ["=", "यह कैसा दिख सकता है:"],
  Fair: ["=", "उचित"],
  "— no unfair category": ["— none of the eight", "— आठों में से कोई नहीं"],
  "(then next)": ["(then go to the next)", "(फिर अगला)"],
  "Document units": ["Sentences of the document", "दस्तावेज़ के वाक्य"],
  fair: ["=", "उचित"],
  Keys: ["Keyboard keys", "कीबोर्ड कुंजियाँ"],
  "toggle a category": ["mark or unmark a type", "प्रकार चुनें या हटाएँ"],
  "fair, then next": ["fair, then go to the next", "उचित, फिर अगला"],
  "Labels save instantly. A unit stays “–” until you label it or mark it fair: there are no silent defaults.":
    [
      "Your marks are saved at once. A sentence shows “–” until you mark it or choose fair. Nothing is marked for you.",
      "आपके निशान तुरंत सहेजे जाते हैं। जब तक आप वाक्य को चिह्नित न करें या उचित न चुनें, वह “–” दिखाता है। आपके लिए कुछ भी अपने-आप चिह्नित नहीं होता।",
    ],
  "Judge each sentence on its own wording, following the Lippi et al. guidelines. When unsure whether a clause is potentially unfair, apply the guideline definition, not your own view of fairness.":
    [
      "Judge each sentence only by its own words. If you are not sure, follow the descriptions of the types on the left, not your own idea of what is fair.",
      "हर वाक्य को सिर्फ़ उसके अपने शब्दों से परखें। अनिश्चित हों तो बाईं ओर दिए प्रकारों के विवरण के अनुसार चलें, न कि निष्पक्षता के अपने विचार के अनुसार।",
    ],
  "Cohen's kappa on units both annotators labelled; per-label kappa is unstable when positives < ~10.":
    [
      "Agreement score (Cohen’s kappa) on the sentences both people marked. For a single type with fewer than about 10 examples, the score is not steady.",
      "उन वाक्यों पर सहमति का अंक (Cohen का kappa) जिन्हें दोनों व्यक्तियों ने चिह्नित किया। जिस प्रकार के लगभग 10 से कम उदाहरण हों, उसका अंक स्थिर नहीं होता।",
    ],

  // ── Explanation study: overview, protocol, status ────────────────────────────────────────────────
  "Could not load the study:": ["Could not open the study:", "अध्ययन नहीं खुल सका:"],
  "Loading the study…": ["=", "अध्ययन लोड हो रहा है…"],
  "This is a small study for the project report. It asks one question: does each plain-language reason really follow from the exact words of the clause it points at? Automatic scores cannot answer that, so two people rate it by hand.":
    [
      "This is a small study for the project report. It asks one question: does each easy-words reason really follow from the exact words of the clause it points at? A computer score cannot answer that, so two people check it by hand.",
      "यह प्रोजेक्ट रिपोर्ट के लिए एक छोटा अध्ययन है। यह एक ही सवाल पूछता है: सरल भाषा में दिया हर कारण क्या सचमुच उस खंड के सटीक शब्दों से निकलता है जिस ओर वह इशारा करता है? कंप्यूटर के स्कोर इसका जवाब नहीं दे सकते, इसलिए दो लोग इसे हाथ से परखते हैं।",
    ],
  "The two people do not know which tool wrote each reason. This is called “blinded”: it stops them from favouring a tool.":
    [
      "The two people are not told which tool wrote each reason. This is called “blinded”. It stops them from favouring one tool.",
      "दोनों लोगों को नहीं बताया जाता कि हर कारण किस टूल ने लिखा। इसे “ब्लाइंडेड” कहते हैं; इससे वे किसी एक टूल का पक्ष नहीं ले पाते।",
    ],
  "Step 1 below, “Freeze the codebook”, locks the rating rules before anyone rates, so the rules cannot be changed quietly later. It affects only this study, not the contract checker.":
    [
      "Step 1 below, “Lock the rules (freeze the codebook)”, locks the rating rules before anyone starts rating, so nobody can change the rules quietly later. It affects only this study. It does not change the contract checker.",
      "नीचे चरण 1, “नियम लॉक करें (कोडबुक फ़्रीज़ करें)”, किसी के रेटिंग शुरू करने से पहले रेटिंग के नियमों को लॉक कर देता है, ताकि बाद में नियम चुपके से न बदले जा सकें। यह सिर्फ़ इसी अध्ययन पर असर डालता है, अनुबंध जाँचकर्ता पर नहीं।",
    ],
  "Study steps": ["=", "अध्ययन के चरण"],
  Protocol: ["Steps", "प्रक्रिया"],
  Codebook: ["Rules (codebook)", "नियम (कोडबुक)"],
  Annotate: ["Rate items", "आइटम परखें"],
  Agreement: ["=", "सहमति"],
  Adjudicate: ["Settle disagreements", "असहमति सुलझाएँ"],
  "Results (unblinds)": ["Results (shows the tool names)", "परिणाम (टूल के नाम खुलते हैं)"],
  "{what}: done.": ["=", "{what}: हो गया।"],
  Freeze: ["Lock the rules", "नियम लॉक करना"],
  "Freeze the codebook": [
    "Lock the rules (freeze the codebook)",
    "नियम लॉक करें (कोडबुक फ़्रीज़ करें)",
  ],
  "The codebook is the rulebook that the raters follow. Freezing saves a fingerprint of it, with the date, so nobody can quietly change the rules after seeing results. You cannot undo it from the app, so freeze only when the rules are final. It affects only this study, not the contract checker.":
    [
      "The codebook is the list of rules the two people follow when they rate. “Freezing” locks it: the app saves a fingerprint of the rules and today’s date. After that, if anyone changes the rules, the app shows a warning. You cannot unfreeze from the app, so do it only when the rules are final. It affects only this study. It does not change the contract checker or any other page.",
      "कोडबुक वह नियम-पुस्तिका है जिसे रेटिंग करने वाले दोनों लोग मानते हैं। “फ़्रीज़” करने पर ऐप इन नियमों का एक फ़िंगरप्रिंट और आज की तारीख़ सहेज लेता है। इसके बाद अगर कोई नियम बदले तो ऐप चेतावनी दिखाता है, ताकि नतीजे देखने के बाद नियम चुपके से न बदले जा सकें। ऐप से इसे वापस नहीं किया जा सकता, इसलिए तभी करें जब नियम अंतिम हों। यह सिर्फ़ इसी अध्ययन पर असर डालता है, अनुबंध जाँचकर्ता या किसी और पेज पर नहीं।",
    ],
  "Freeze codebook v1.0": ["Lock the rules (codebook v1.0)", "नियम लॉक करें (कोडबुक v1.0)"],
  "Freeze the codebook?": ["Lock the rules?", "नियम लॉक करें?"],
  "Freezing saves a fingerprint (hash) of the codebook, with today’s date, in the file data/annotations/study/codebook.lock.json. After that, any edit to the codebook is shown as “modified after freeze”. You cannot undo this from the app. It affects only this study, not the contract checker or any other page. Do it once, when the codebook is final and before anyone rates.":
    [
      "This saves a fingerprint (hash) of the codebook, with today’s date, in a small file: data/annotations/study/codebook.lock.json. After that, if the codebook is changed, the app shows “changed after locking”. You cannot undo this from the app. It affects only this study. It does not change the contract checker or any other page. Do it once, when the rules are final and before anyone starts rating.",
      "इससे कोडबुक का फ़िंगरप्रिंट (hash) और आज की तारीख़ एक छोटी फ़ाइल में सहेज ली जाती है: data/annotations/study/codebook.lock.json। इसके बाद कोडबुक बदलने पर ऐप “लॉक के बाद बदला गया” दिखाता है। ऐप से इसे वापस नहीं किया जा सकता। यह सिर्फ़ इसी अध्ययन पर असर डालता है, अनुबंध जाँचकर्ता या किसी और पेज पर नहीं। इसे एक ही बार करें, जब नियम अंतिम हों और किसी के रेटिंग शुरू करने से पहले।",
    ],
  "Freeze it": ["Yes, lock the rules", "हाँ, लॉक करें"],
  "Draw the blinded sample": ["Pick the items to rate", "रेटिंग के आइटम चुनें"],
  "TF-IDF versus Legal-BERT, 25 each: 13 true positives, 8 false positives, 4 rare-label; fixed seed; plus 10 pilot items. About 40% come from your Indian sample once it is annotated.":
    [
      "The app picks 25 flagged clauses from each of two checkers (TF-IDF and Legal-BERT): 13 correct flags, 8 wrong flags and 4 of rare types. It picks them in a fixed way, so the pick can be repeated. It adds 10 practice items. About 40% come from your Indian documents, once you have marked them.",
      "ऐप दो जाँचकर्ताओं (TF-IDF और Legal-BERT) में से हर एक के 25 फ़्लैग किए खंड चुनता है: 13 सही फ़्लैग, 8 गलत फ़्लैग और 4 दुर्लभ प्रकार के। चुनाव एक तय तरीके से होता है, ताकि दोहराया जा सके। साथ में 10 अभ्यास आइटम होते हैं। लगभग 40% आपके भारतीय दस्तावेज़ों से आते हैं, बशर्ते आप उन्हें चिह्नित कर चुके हों।",
    ],
  "Build sample": ["Pick the items", "आइटम चुनें"],
  "Draw the blinded sample?": ["Pick the items to rate?", "रेटिंग के आइटम चुनें?"],
  "This draws the study items with the fixed seed and writes the blinded item list and the answer key. Do it once, after the Indian sample is annotated if you want Indian items in the study.":
    [
      "The app now picks the items the two people will rate. It saves the list of items (without the tool names) and a separate answer key. Do this once. If you want Indian documents in the study, mark them first on the Indian documents page.",
      "ऐप अब वे आइटम चुनता है जिन्हें दोनों लोग परखेंगे। वह आइटमों की सूची (टूल के नामों के बिना) और अलग से उत्तर-कुंजी सहेजता है। इसे एक ही बार करें। अगर अध्ययन में भारतीय दस्तावेज़ चाहिए, तो पहले उन्हें भारतीय दस्तावेज़ पेज पर चिह्नित करें।",
    ],
  "Draw the sample": ["Yes, pick the items", "हाँ, आइटम चुनें"],
  "Pilot: both annotators, 10 items": [
    "Practice round: both people rate the same 10 items",
    "अभ्यास दौर: दोनों व्यक्ति वही 10 आइटम परखते हैं",
  ],
  "Krippendorff α on axis 3 must reach {threshold} (or be overridden with a recorded reason). With only 10 items α is noisy: treat a miss as a prompt to re-read the codebook together, not as a verdict.":
    [
      "The agreement score (Krippendorff’s α) on question 3 must reach {threshold}, or you must write down a reason to go on anyway. With only 10 items the score jumps around. If it is low, read the rules together again; it is not a verdict.",
      "सवाल 3 पर सहमति का अंक (Krippendorff का α) {threshold} तक पहुँचना चाहिए, वरना आगे बढ़ने का कारण लिखना होगा। सिर्फ़ 10 आइटमों पर अंक उछलता रहता है। कम हो तो नियम साथ बैठकर दोबारा पढ़ें; यह कोई फ़ैसला नहीं है।",
    ],
  "Main round": ["=", "मुख्य दौर"],
  "Both annotate a 20-item overlap; the other 30 are split between the two annotators. About 45 items each. No skipping; forced completion.":
    [
      "Both people rate the same 20 items. The other 30 are split between them. That is about 45 items each. You cannot skip an item.",
      "दोनों व्यक्ति वही 20 आइटम परखते हैं। बाकी 30 उनके बीच बाँट दिए जाते हैं। यानी हर एक के लगभग 45 आइटम। कोई आइटम छोड़ा नहीं जा सकता।",
    ],
  "Resolve disagreements by discussion; the rule is recorded per item. Agreement is reported before and after.":
    [
      "Where the two people disagree, they talk and agree on one answer. The app saves the rule they used for each item. The agreement is reported before and after.",
      "जहाँ दोनों असहमत हों, वे बात करके एक उत्तर तय करते हैं। ऐप हर आइटम के लिए इस्तेमाल हुआ नियम सहेजता है। सहमति पहले और बाद, दोनों बताई जाती है।",
    ],
  "Open queue": ["Open the list", "सूची खोलें"],
  "Unblind and analyse": ["Reveal and analyse", "नाम खोलें और विश्लेषण करें"],
  "Faithfulness rate per system with intervals, the true-positive / false-positive / rare breakdown, the error taxonomy, and the link to the automatic metrics.":
    [
      "Only now does the app show which tool wrote each reason. It then shows, for each tool, how often its reasons really follow the words (with a likely range), where the mistakes are, and how this compares with the automatic scores.",
      "अब जाकर ऐप बताता है कि हर कारण किस टूल ने लिखा। फिर वह हर टूल के लिए दिखाता है कि उसके कारण कितनी बार सचमुच शब्दों से निकलते हैं (संभावित सीमा के साथ), गलतियाँ कहाँ हैं, और यह स्वचालित अंकों से कैसे मेल खाता है।",
    ],
  "MODIFIED after freeze": ["CHANGED after locking", "लॉक के बाद बदला गया"],
  "frozen · v{version}": ["locked · v{version}", "लॉक · v{version}"],
  "not frozen": ["not locked yet", "अभी लॉक नहीं"],
  "Frozen at {when}. Any later edit changes the hash and is shown here.": [
    "Locked on {when}. If the rules are changed after this, the fingerprint changes and a warning appears here.",
    "{when} पर लॉक हुआ। इसके बाद नियम बदलने पर फ़िंगरप्रिंट बदल जाएगा और यहाँ चेतावनी दिखेगी।",
  ],
  "{main} main + {pilot} pilot": [
    "{main} main + {pilot} practice",
    "{main} मुख्य + {pilot} अभ्यास",
  ],
  "seed {seed}": ["random seed {seed}", "सीड {seed}"],
  "Unfair-ToS test": ["Public test set", "सार्वजनिक परीक्षण-सेट"],
  "Shortfalls:": ["Items we could not fill:", "जो आइटम पूरे नहीं मिले:"],
  "{who} progress": ["{who}: progress", "{who} की प्रगति"],
  "Pilot gate": ["Practice-round check", "अभ्यास दौर की जाँच"],
  "passed · α = {alpha}": ["passed · agreement score {alpha}", "पास · सहमति का अंक {alpha}"],
  overridden: ["skipped (reason saved)", "छोड़ा गया (कारण सहेजा)"],
  "{n}/{needed} paired": ["{n}/{needed} rated by both", "{n}/{needed} दोनों ने परखे"],
  "α = {alpha}": ["agreement score {alpha}", "सहमति का अंक {alpha}"],
  "No items have been drawn yet. The sampler reads the flagged clauses of each system from this file:":
    [
      "No items have been picked yet. The app reads the clauses flagged by each checker from this file:",
      "अभी कोई आइटम नहीं चुना गया। ऐप हर जाँचकर्ता के फ़्लैग किए खंड इस फ़ाइल से पढ़ता है:",
    ],
  "The file is made, on the CPU only, by this command:": [
    "This file is made by this command (it uses only the CPU):",
    "यह फ़ाइल इस कमांड से बनती है (सिर्फ़ CPU चलता है):",
  ],
  "To include Indian items, mark the Indian documents first.": [
    "To include Indian items, first mark the Indian documents.",
    "भारतीय आइटम शामिल करने के लिए पहले भारतीय दस्तावेज़ चिह्नित करें।",
  ],
  "Why this design": ["Why the study is built this way", "अध्ययन ऐसा क्यों बनाया गया"],
  "Blinded:": ["Names hidden:", "नाम छिपे हैं:"],
  "annotators never see which system wrote an explanation, its confidence, or the gold label; the key stays on the server until you open Results.":
    [
      "the two people never see which tool wrote a reason, how sure the tool was, or what the right answer is. The answer key stays on the server until you open Results.",
      "दोनों व्यक्ति कभी नहीं देखते कि कारण किस टूल ने लिखा, टूल को कितना भरोसा था, या सही उत्तर क्या है। उत्तर-कुंजी तब तक सर्वर पर रहती है जब तक आप परिणाम नहीं खोलते।",
    ],
  "n = 25 per system": ["25 items per tool", "हर टूल के 25 आइटम"],
  "gives roughly a ±20-point interval on a proportion: enough to see a gap of 30 points or more, not a small one. This is a college-scale study and the write-up should say so.":
    [
      "gives a likely range of about ±20 points. That is enough to see a big gap (30 points or more), but not a small one. This is a college-sized study.",
      "का मतलब है लगभग ±20 अंक की संभावित सीमा। इतना बड़ा अंतर (30 अंक या ज़्यादा) दिख जाता है, छोटा नहीं। यह कॉलेज-स्तर का अध्ययन है।",
    ],
  "Pilot gate:": ["Practice-round check:", "अभ्यास दौर की जाँच:"],
  "a codebook two people cannot apply consistently measures the codebook, not the systems.": [
    "if two people cannot follow the rules in the same way, the study measures the rules, not the tools.",
    "अगर दो लोग नियमों को एक जैसा लागू नहीं कर पाते, तो अध्ययन टूलों को नहीं, नियमों को माप रहा है।",
  ],
  "Expertise:": ["Who can rate:", "कौन परख सकता है:"],
  "non-lawyers can judge “does the explanation follow from the span?” (logic); they cannot judge “is this clause unfair?”. Only the former is measured.":
    [
      "people who are not lawyers can judge “does the reason follow from the highlighted words?” (logic). They cannot judge “is this clause unfair?”. Only the first is measured.",
      "जो वकील नहीं हैं वे परख सकते हैं कि “क्या कारण हाइलाइट किए शब्दों से निकलता है?” (तर्क)। वे यह नहीं परख सकते कि “क्या यह खंड अनुचित है?”। केवल पहला ही मापा जाता है।",
    ],
  sha256: ["fingerprint (sha256)", "फ़िंगरप्रिंट (sha256)"],
  "· MODIFIED since freeze": ["· CHANGED since locking", "· लॉक के बाद बदला गया"],
  "· frozen": ["· locked", "· लॉक"],
  "· not frozen": ["· not locked yet", "· अभी लॉक नहीं"],
  "This is the codebook in your language, for reading. The official text, the one that is frozen and fingerprinted, is the English one.":
    [
      "This is the codebook in plain words, for reading. The official text, the one that is locked and fingerprinted, is the English one.",
      "यह कोडबुक आपकी भाषा में, पढ़ने के लिए है। आधिकारिक पाठ, जो लॉक और फ़िंगरप्रिंट किया जाता है, अंग्रेज़ी वाला है।",
    ],

  // ── Explanation study: rating form ────────────────────────────────────────────────────────────────
  "predicted type": ["type the tool predicted", "टूल द्वारा बताया प्रकार"],
  "Clause with the highlighted span": [
    "Clause with the highlighted words",
    "हाइलाइट किए शब्दों वाला खंड",
  ],
  "Explanation to judge": ["The reason to judge", "परखने के लिए कारण"],
  "Draw the sample first (Protocol tab).": [
    "Pick the items first (Steps tab).",
    "पहले आइटम चुनें (प्रक्रिया टैब)।",
  ],
  "{done}/{total} · pilot {pd}/{pt} · overlap {od}/{ot} · solo {sd}/{st}": [
    "{done}/{total} · practice {pd}/{pt} · shared {od}/{ot} · own {sd}/{st}",
    "{done}/{total} · अभ्यास {pd}/{pt} · साझा {od}/{ot} · अपने {sd}/{st}",
  ],
  "Your progress": ["=", "आपकी प्रगति"],
  "The main round is locked until the pilot passes (α ≥ {threshold}). Pilot pairs: {n}/{needed}{alpha}. Finish the pilot in both annotator roles, check the Agreement tab, then continue, or override there with a recorded reason.":
    [
      "The main round is locked until the practice round passes (agreement score at least {threshold}). Items rated by both so far: {n}/{needed}{alpha}. Finish the practice round as both people, look at the Agreement tab, then go on. Or skip the check there and write down a reason.",
      "मुख्य दौर तब तक बंद है जब तक अभ्यास दौर पास न हो (सहमति का अंक कम से कम {threshold})। अब तक दोनों द्वारा परखे आइटम: {n}/{needed}{alpha}। अभ्यास दौर दोनों व्यक्तियों के रूप में पूरा करें, सहमति टैब देखें, फिर आगे बढ़ें। या वहाँ जाँच छोड़कर कारण लिख दें।",
    ],
  ", α = {alpha}": [", agreement score {alpha}", ", सहमति का अंक {alpha}"],
  "All assigned items are labelled. Check the Agreement tab, then adjudicate disagreements.": [
    "All your items are rated. Look at the Agreement tab, then settle the disagreements.",
    "आपको दिए सभी आइटम परख लिए गए। सहमति टैब देखें, फिर असहमतियाँ सुलझाएँ।",
  ],
  "Pilot item": ["Practice item", "अभ्यास आइटम"],
  "Overlap item": ["Shared item (both of you rate it)", "साझा आइटम (दोनों इसे परखते हैं)"],
  "Solo item": ["Your own item (only you rate it)", "आपका अपना आइटम (सिर्फ़ आप परखते हैं)"],
  "editing a saved label": ["changing an answer you saved", "सहेजा हुआ उत्तर बदल रहे हैं"],
  "item {id}": ["=", "आइटम {id}"],
  "Judge only against the highlighted span. The surrounding text is there so you can see whether the span was clipped or padded.":
    [
      "Judge only by the highlighted words. The text around them is only there so you can see whether the highlight was cut short or has extra words.",
      "सिर्फ़ हाइलाइट किए शब्दों के आधार पर परखें। आसपास का पाठ सिर्फ़ यह देखने के लिए है कि हाइलाइट कहीं कट तो नहीं गया या उसमें फ़ालतू शब्द तो नहीं हैं।",
    ],
  "Go back:": ["Go back to:", "वापस जाएँ:"],
  "1 · Is the highlight verbatim?": [
    "1 · Are the highlighted words copied exactly from the clause?",
    "1 · क्या हाइलाइट किए शब्द खंड से हू-ब-हू लिए गए हैं?",
  ],
  "2 · Span relevance": [
    "2 · Do the highlighted words show the key part?",
    "2 · क्या हाइलाइट किए शब्दों में मुख्य हिस्सा है?",
  ],
  "3 · Does every claim follow from the span?": [
    "3 · Does everything the reason says follow from the highlighted words?",
    "3 · क्या कारण की हर बात हाइलाइट किए शब्दों से निकलती है?",
  ],
  "Quote the first unsupported claim, then pick a category": [
    "Copy the first part that does not follow, then pick the kind of mistake",
    "पहला हिस्सा जो नहीं निकलता, उसे कॉपी करें, फिर गलती का प्रकार चुनें",
  ],
  "Copy the first claim in the explanation that the span does not support": [
    "Copy the first thing the reason says that is not in the highlighted words",
    "कारण की पहली वह बात कॉपी करें जो हाइलाइट किए शब्दों में नहीं है",
  ],
  "4 · Usefulness to a non-lawyer (judge apart from correctness)": [
    "4 · How useful is the reason for someone who is not a lawyer? (Judge this separately from whether it is right.)",
    "4 · जो वकील नहीं है, उसके लिए कारण कितना काम का है? (इसे सही-गलत से अलग परखें।)",
  ],
  "Saving…": ["=", "सहेजा जा रहा है…"],
  "Save changes": ["=", "बदलाव सहेजें"],
  "Save & next": ["Save and go to the next", "सहेजें और अगला"],
  "Complete every axis: there is no skip.": [
    "Answer every question. You cannot skip.",
    "हर सवाल का उत्तर दें। छोड़ा नहीं जा सकता।",
  ],
  "2 · operative language, nothing extra": [
    "2 · the key words, and nothing extra",
    "2 · मुख्य शब्द, और कुछ फ़ालतू नहीं",
  ],
  "1 · padded or clipped": [
    "1 · has extra words, or some key words are cut off",
    "1 · फ़ालतू शब्द हैं, या कुछ मुख्य शब्द कट गए",
  ],
  "0 · not the operative language": [
    "0 · the key words are not there",
    "0 · मुख्य शब्द इसमें नहीं हैं",
  ],
  Faithful: ["Follows fully", "पूरी तरह आधारित"],
  "every claim is supported by the span": [
    "everything the reason says is in the highlighted words",
    "कारण की हर बात हाइलाइट किए शब्दों में है",
  ],
  "Partially supported": ["Follows partly", "आंशिक रूप से आधारित"],
  "main claim supported, some detail is not": [
    "the main point is there, but a detail is not",
    "मुख्य बात है, पर कोई ब्योरा नहीं है",
  ],
  Unsupported: ["Does not follow", "बिना आधार"],
  "a substantive claim is not derivable from the span": [
    "an important point is not in the highlighted words",
    "कोई ज़रूरी बात हाइलाइट किए शब्दों में नहीं है",
  ],
  Contradictory: ["Contradicts", "विरोधाभासी"],
  "a claim the span contradicts": [
    "the highlighted words say the opposite",
    "हाइलाइट किए शब्द उलटा कहते हैं",
  ],
  "Invented detail": ["Made-up detail", "गढ़ा हुआ ब्योरा"],
  "Polarity error": ["Says the opposite", "उलटी बात"],
  "Over-generalisation": ["Says too much", "ज़रूरत से ज़्यादा सामान्यीकरण"],
  "Label leakage": ["General description, not this clause", "सामान्य विवरण, इस खंड का नहीं"],
  "Clipped / padded span": ["Wrong piece highlighted", "गलत अंश हाइलाइट हुआ"],
  "1 · unusable": ["1 · cannot be used", "1 · काम का नहीं"],
  "2 · hard to follow": ["=", "2 · समझना कठिन"],
  "3 · generic": ["3 · too general", "3 · बहुत सामान्य"],
  "4 · clear, one vague part": ["4 · clear, one part is vague", "4 · साफ़, एक हिस्सा अस्पष्ट"],
  "5 · clear and concrete": ["5 · clear and specific", "5 · साफ़ और ठोस"],

  // ── Explanation study: agreement, adjudication, results ──────────────────────────────────────────
  "{title}: no paired items yet.": [
    "{title}: no items rated by both yet.",
    "{title}: अभी कोई आइटम दोनों ने नहीं परखा।",
  ],
  "(n = {n})": ["({n} items)", "({n} आइटम)"],
  Axis: ["Question", "सवाल"],
  "α / κ": ["Agreement score", "सहमति का अंक"],
  "95% CI": ["Likely range (95%)", "संभावित सीमा (95%)"],
  "% agree": ["% same answer", "% एक जैसा उत्तर"],
  "faithful vs not (nominal α)": ["follows vs does not follow", "निकलता है बनाम नहीं निकलता"],
  "3 · Faithfulness (ordinal α)": ["3 · Does the reason follow?", "3 · क्या कारण निकलता है?"],
  "2 · Span relevance (ordinal α)": [
    "2 · Are the key words highlighted?",
    "2 · क्या मुख्य शब्द हाइलाइट हैं?",
  ],
  "4 · Usefulness (ordinal α)": ["4 · Is it useful?", "4 · क्या यह काम का है?"],
  "1 · Span validity (Cohen κ)": ["1 · Copied exactly?", "1 · हू-ब-हू लिया गया?"],
  "No sample yet.": ["No items have been picked yet.", "अभी कोई आइटम नहीं चुना गया।"],
  "Krippendorff α, axis 3 · gate ≥ {threshold} · {n}/{needed} pilot items paired": [
    "Agreement score (Krippendorff’s α) on question 3 · needed: at least {threshold} · {n}/{needed} practice items rated by both",
    "सवाल 3 पर सहमति का अंक (Krippendorff का α) · ज़रूरी: कम से कम {threshold} · {n}/{needed} अभ्यास आइटम दोनों ने परखे",
  ],
  "Gate passed: the main round is unlocked.": [
    "Check passed: the main round is open.",
    "जाँच पास: मुख्य दौर खुल गया।",
  ],
  "Overridden: “{reason}”": [
    "Check skipped. Reason: “{reason}”",
    "जाँच छोड़ी गई। कारण: “{reason}”",
  ],
  "If α stays below {threshold}: revise the codebook (bump the version), draw a fresh pilot, repeat. Last resort: collapse axis 3 to faithful / not, and report that you did, with the original four-way distribution.":
    [
      "If the score stays below {threshold}: improve the rules (the codebook), give them a new version number, pick fresh practice items and try again. Last resort: reduce question 3 to just “follows / does not follow”, and say in the report that you did.",
      "अगर अंक {threshold} से नीचे रहे: नियमों (कोडबुक) को सुधारें, उन्हें नया संस्करण-क्रमांक दें, नए अभ्यास आइटम चुनें और फिर करें। आख़िरी उपाय: सवाल 3 को सिर्फ़ “निकलता है / नहीं निकलता” तक सीमित करें, और रिपोर्ट में बताएँ कि ऐसा किया।",
    ],
  "Override (recorded in the study log)": [
    "Skip the check (saved in the study log)",
    "जाँच छोड़ें (अध्ययन लॉग में दर्ज)",
  ],
  "Why proceeding is justified (at least 10 characters)": [
    "Why it is fine to go on (at least 10 characters)",
    "आगे बढ़ना ठीक क्यों है (कम से कम 10 अक्षर)",
  ],
  "Override the gate": ["Skip the check", "जाँच छोड़ें"],
  Pilot: ["Practice round", "अभ्यास दौर"],
  "Main-round overlap, before adjudication": [
    "Main round, items both rated, before settling disagreements",
    "मुख्य दौर, दोनों के परखे आइटम, असहमति सुलझाने से पहले",
  ],
  "After adjudication (annotator 1 vs final)": [
    "After settling disagreements (Person 1 against the final answer)",
    "असहमति सुलझाने के बाद (व्यक्ति 1 बनाम अंतिम उत्तर)",
  ],
  "Expect α of about 0.6 to 0.75 on axis 3. Above 0.9 the task is probably easier than assumed: check for a leak.":
    [
      "A score of about 0.6 to 0.75 on question 3 is normal. Above 0.9 the task is probably easier than expected: check that the tool names or the answers were not visible.",
      "सवाल 3 पर लगभग 0.6 से 0.75 का अंक सामान्य है। 0.9 से ऊपर का मतलब है कि काम शायद उम्मीद से आसान था: जाँचें कि टूल के नाम या उत्तर कहीं दिखे तो नहीं।",
    ],
  verbatim: ["copied exactly", "हू-ब-हू"],
  "NOT verbatim": ["NOT copied exactly", "हू-ब-हू नहीं"],
  "relevance {n}": ["key words {n}/2", "मुख्य शब्द {n}/2"],
  "useful {n}": ["useful {n}/5", "उपयोगिता {n}/5"],
  "No disagreements yet: they appear once both annotators have labelled overlap items.": [
    "No disagreements yet. They show up when both people have rated the shared items.",
    "अभी कोई असहमति नहीं। यह तब दिखती है जब दोनों व्यक्ति साझा आइटम परख लें।",
  ],
  "{open} open": ["{open} still to settle", "{open} सुलझाना बाकी"],
  "of {total} disagreements · {done} adjudicated": [
    "of {total} disagreements · {done} settled",
    "{total} असहमतियों में से · {done} सुलझीं",
  ],
  "Previous disagreement": ["=", "पिछली असहमति"],
  "Next disagreement": ["=", "अगली असहमति"],
  "Differ on:": ["They differ on:", "इन पर असहमति:"],
  adjudicated: ["settled", "सुलझा"],
  "Final decision": ["Final answer", "अंतिम उत्तर"],
  "Verbatim?": ["Copied exactly?", "हू-ब-हू लिया गया?"],
  Verbatim: ["Copied exactly", "हू-ब-हू लिया गया"],
  "Span relevance": ["Key words highlighted?", "मुख्य शब्द हाइलाइट हैं?"],
  Faithfulness: ["Does the reason follow?", "क्या कारण निकलता है?"],
  "First unsupported claim": ["First part that does not follow", "पहला हिस्सा जो नहीं निकलता"],
  "Error category": ["Kind of mistake", "गलती का प्रकार"],
  "Error category…": ["Kind of mistake…", "गलती का प्रकार…"],
  Usefulness: ["Useful?", "उपयोगिता"],
  "Rule used": ["Rule you used", "इस्तेमाल किया नियम"],
  "e.g. “lower rating wins”, “defer to the codebook rule on numbers”": [
    "for example “the lower rating wins”, “follow the codebook rule on numbers”",
    "जैसे “कम रेटिंग मान्य”, “संख्याओं पर कोडबुक का नियम मानें”",
  ],
  "Save adjudication": ["Save the final answer", "अंतिम उत्तर सहेजें"],
  "Start from annotator 1’s labels": [
    "Start from Person 1’s answers",
    "व्यक्ति 1 के उत्तरों से शुरू करें",
  ],
  "Unblind and show results": [
    "Show the tool names and the results",
    "टूल के नाम और परिणाम दिखाएँ",
  ],
  "Opening this tab reveals which system produced each explanation. Do it only when annotation (and adjudication) is complete: the blinding is what makes the study valid.":
    [
      "Opening this tab shows which tool wrote each reason. Do this only when all rating (and settling of disagreements) is finished. Hiding the names is what makes the study fair.",
      "यह टैब खोलने पर पता चलता है कि हर कारण किस टूल ने लिखा। इसे तभी करें जब सारी रेटिंग (और असहमति सुलझाना) पूरी हो चुकी हो। नाम छिपे रहना ही अध्ययन को निष्पक्ष बनाता है।",
    ],
  "Faithfulness rate per system (95% bootstrap interval)": [
    "How often each tool’s reasons really follow the words (likely range, 95%)",
    "हर टूल के कारण कितनी बार सचमुच शब्दों से निकलते हैं (संभावित सीमा, 95%)",
  ],
  "Export CSV": ["Save as CSV file", "CSV फ़ाइल सहेजें"],
  "{name}: {rate} faithful, interval {low} to {high}": [
    "{name}: {rate} follow the words, likely range {low} to {high}",
    "{name}: {rate} शब्दों से निकलते हैं, संभावित सीमा {low} से {high}",
  ],
  "≥ partial": ["at least partly", "कम से कम आंशिक"],
  "Fully faithful explanations. Sources: {sources}. The judgements come from non-experts on a logical question (does it follow from the span?), not on whether a clause is actually unfair.":
    [
      "These are the reasons that follow fully. Sources: {sources}. The ratings come from non-experts and are about a logical question (does it follow from the highlighted words?), not about whether a clause is really unfair.",
      "ये वे कारण हैं जो पूरी तरह निकलते हैं। स्रोत: {sources}। रेटिंग ग़ैर-विशेषज्ञों की हैं और एक तार्किक सवाल पर हैं (क्या यह हाइलाइट किए शब्दों से निकलता है?), इस पर नहीं कि खंड सचमुच अनुचित है या नहीं।",
    ],
  "Where unfaithfulness lives: true positives, false positives, rare labels": [
    "Where the mistakes are: correct flags, wrong flags, rare types",
    "गलतियाँ कहाँ हैं: सही फ़्लैग, गलत फ़्लैग, दुर्लभ प्रकार",
  ],
  "true positives": ["correct flags", "सही फ़्लैग"],
  "false positives": ["wrong flags", "गलत फ़्लैग"],
  "rare labels": ["rare types", "दुर्लभ प्रकार"],
  "Unfaithfulness concentrating in false positives is the practically important result: that is when a fluent wrong reason does the most harm.":
    [
      "If most mistakes are in the wrong flags, that is the result that matters most in practice: a smooth but wrong reason does the most harm there.",
      "अगर ज़्यादातर गलतियाँ गलत फ़्लैगों में हों, तो व्यवहार में सबसे अहम नतीजा वही है: वहाँ चिकना पर गलत कारण सबसे ज़्यादा नुकसान करता है।",
    ],
  "Fluent but unfaithful (usefulness 4 or more, and not faithful)": [
    "Smooth but wrong (usefulness 4 or more, but the reason does not follow)",
    "चिकना पर गलत (उपयोगिता 4 या ज़्यादा, पर कारण नहीं निकलता)",
  ],
  rate: ["how often", "कितनी बार"],
  "mean usefulness": ["average usefulness", "औसत उपयोगिता"],
  "Usefulness is rated independently of correctness on purpose. A high value here alongside low faithfulness is the dissociation the project is looking for.":
    [
      "Usefulness is rated separately from correctness on purpose. A high value here together with a low “follows” rate is exactly the gap the project is looking for.",
      "उपयोगिता को जानबूझकर सही-गलत से अलग परखा जाता है। यहाँ ऊँचा मान और “निकलता है” की कम दर साथ हों, तो यही वह अंतर है जिसे प्रोजेक्ट खोज रहा है।",
    ],
  "Public benchmark versus Indian text": [
    "Public test set versus Indian text",
    "सार्वजनिक परीक्षण-सेट बनाम भारतीय पाठ",
  ],
  "Items from": ["=", "आइटम कहाँ से"],
  n: ["items", "आइटम"],
  faithful: ["follow", "निकलते हैं"],
  "With a few dozen items the intervals overlap heavily: read this as a description of what the annotators saw, not as a test.":
    [
      "With only a few dozen items the ranges overlap a lot. Read this as a description of what the two people saw, not as a proof.",
      "सिर्फ़ कुछ दर्जन आइटमों पर संभावित सीमाएँ काफ़ी मिल जाती हैं। इसे दोनों व्यक्तियों ने जो देखा उसका वर्णन मानें, प्रमाण नहीं।",
    ],
  "Error taxonomy": ["Kinds of mistake", "गलतियों के प्रकार"],
  Category: ["Kind", "प्रकार"],
  count: ["how many", "कितने"],
  example: ["=", "उदाहरण"],
  "No unfaithful items coded.": ["No mistakes have been recorded.", "कोई गलती दर्ज नहीं हुई।"],
  "Human versus automatic faithfulness": [
    "People versus automatic scores",
    "लोगों की रेटिंग बनाम स्वचालित अंक",
  ],
  "settled by discussion": ["settled by talking", "चर्चा से सुलझे"],
  "both agreed": ["both people agreed", "दोनों सहमत"],
  "Annotator 1’s label, disagreement not settled": [
    "Person 1’s answer (disagreement not settled)",
    "व्यक्ति 1 का उत्तर (असहमति बाकी)",
  ],
  "Annotator 1 only": ["Person 1 alone", "सिर्फ़ व्यक्ति 1"],
  "Annotator 2 only": ["Person 2 alone", "सिर्फ़ व्यक्ति 2"],
  Comprehensiveness: ["Comprehensiveness (automatic score)", "व्यापकता (स्वचालित अंक)"],
  "Sufficiency (negated)": [
    "Sufficiency (automatic score, flipped)",
    "पर्याप्तता (स्वचालित अंक, उलटा)",
  ],
  "Spearman ρ =": [
    "Link between the two (Spearman ρ; 1 = move together, 0 = no link) =",
    "दोनों के बीच संबंध (Spearman ρ; 1 = साथ चलते हैं, 0 = कोई संबंध नहीं) =",
  ],
  "n = {n}": ["{n} items", "{n} आइटम"],
  "(too few)": ["(too few items)", "(बहुत कम आइटम)"],
  "A weak correlation on legal text is a publishable negative result: the cheap metrics do not track what humans judge.":
    [
      "A weak link on legal text is a useful finding in itself: the quick automatic scores do not follow what people judge.",
      "कानूनी पाठ पर कमज़ोर संबंध अपने-आप में एक उपयोगी नतीजा है: तेज़ स्वचालित अंक वह नहीं पकड़ते जो लोग परखते हैं।",
    ],
  "Validator check (axis 1 versus automatic): {value} agreement.": [
    "Check of the app’s automatic copy-check (question 1 against the app’s own check): {value} agree.",
    "ऐप की स्वचालित नक़ल-जाँच की परख (सवाल 1 बनाम ऐप की अपनी जाँच): {value} सहमत।",
  ],

  // ── live results: the checker against your marks, and the contract you last checked ──
  "As you mark, the app compares its checker with your marks. You can see the comparison at the bottom of this page and on the Results page.":
    [
      "The app compares its checker with your marks as you go. You can see this at the bottom of this page and on the Results page.",
      "जैसे-जैसे आप निशान लगाते हैं, ऐप अपने जाँचकर्ता की तुलना आपके निशानों से करता रहता है। यह तुलना इस पेज के नीचे और परिणाम पेज पर दिखती है।",
    ],
  "Does the checker match your marks?": [
    "Does the checker agree with your marks?",
    "क्या जाँचकर्ता आपके निशानों से मेल खाता है?",
  ],
  "The checker reads the sentences you marked and flags the ones it thinks contain an unfair term. This compares its flags with your marks. It is worked out now, from your marks as they are, so the numbers change when you mark more.":
    [
      "The checker reads the sentences you marked and flags the ones it thinks have an unfair term. Here its flags are compared with your marks. This is worked out right now from your marks, so the numbers change when you mark more.",
      "जाँचकर्ता आपके चिह्नित वाक्य पढ़ता है और जिन्हें वह अनुचित शर्त वाला समझता है उन्हें फ़्लैग करता है। यहाँ उसके फ़्लैग की आपके निशानों से तुलना है। यह अभी, आपके मौजूदा निशानों से निकाली गई है, इसलिए और निशान लगाने पर आँकड़े बदलते हैं।",
    ],
  Checker: ["=", "जाँचकर्ता"],
  "Legal-BERT (slower)": ["=", "Legal-BERT (धीमा)"],
  "How easily it flags": ["How easily the checker flags", "फ़्लैग करने की संवेदनशीलता"],
  "Same as the Review page": ["Same as the Check a contract page", "समीक्षा पेज जैसा"],
  Balanced: ["Balanced (fewer extra flags)", "संतुलित (कम अतिरिक्त फ़्लैग)"],
  "Legal-BERT is reading your sentences. This can take a minute.": [
    "=",
    "Legal-BERT आपके वाक्य पढ़ रहा है। इसमें एक मिनट लग सकता है।",
  ],
  "Comparing…": ["=", "तुलना हो रही है…"],
  "This checker is not available on this computer:": [
    "=",
    "यह जाँचकर्ता इस कंप्यूटर पर उपलब्ध नहीं है:",
  ],
  "Nothing to compare yet": ["=", "तुलना करने को अभी कुछ नहीं"],
  "Mark some sentences on the Indian documents page first: press 1 to 8 for a kind of unfair term, or 0 for fair. Then come back here.":
    [
      "First mark some sentences on the Indian documents page. Press 1 to 8 for a kind of unfair term, or 0 for fair. Then come back here.",
      "पहले भारतीय दस्तावेज़ पेज पर कुछ वाक्य चिह्नित करें: अनुचित शर्त के प्रकार के लिए 1 से 8 दबाएँ, या उचित के लिए 0। फिर यहाँ लौटें।",
    ],
  "Open Indian documents": ["=", "भारतीय दस्तावेज़ खोलें"],
  "Based on {sentences} sentences you marked, in {n} document|Based on {sentences} sentences you marked, in {n} documents":
    [
      "This uses the {sentences} sentences you marked, in {n} document|This uses the {sentences} sentences you marked, in {n} documents",
      "यह आपके चिह्नित {sentences} वाक्यों पर आधारित है, {n} दस्तावेज़ में|यह आपके चिह्नित {sentences} वाक्यों पर आधारित है, {n} दस्तावेज़ों में",
    ],
  "Only {n} sentences so far, so read these numbers as a rough guide.": [
    "You have marked only {n} sentences so far, so treat these numbers as a rough guide.",
    "अब तक सिर्फ़ {n} वाक्य चिह्नित हैं, इसलिए इन आँकड़ों को मोटा अंदाज़ मानें।",
  ],
  "Agreement on unfair or fair": ["Same answer: unfair or fair", "एक जैसा उत्तर: अनुचित या उचित"],
  "Recall: your unfair marks it found": [
    "Your unfair marks the checker found",
    "आपके चिह्नित अनुचित वाक्यों में से जो जाँचकर्ता ने पकड़े",
  ],
  "Precision: its flags that match your marks": [
    "Its flags that match your marks",
    "उसके फ़्लैग जो आपके निशानों से मिले",
  ],
  "You marked": ["=", "आपने चिह्नित किया"],
  "Checker flagged": ["=", "जाँचकर्ता ने फ़्लैग किया"],
  Both: ["Both agree", "दोनों"],
  Missed: ["Missed by checker", "छूटे"],
  Extra: ["Extra flags", "अतिरिक्त"],
  F1: ["Match score", "मिलान अंक"],
  "Any unfair term": ["=", "कोई भी अनुचित शर्त"],
  "Average F1 over the {k} categories you marked at least once: {value}.": [
    "Average match score over the {k} types you marked at least once: {value}.",
    "आपके कम से कम एक बार चिह्नित किए {k} प्रकारों पर औसत मिलान अंक: {value}।",
  ],
  "You marked these, but the checker did not flag them ({n})": [
    "=",
    "आपने इन्हें चिह्नित किया, पर जाँचकर्ता ने फ़्लैग नहीं किया ({n})",
  ],
  "The checker flagged these, but you did not mark them ({n})": [
    "=",
    "जाँचकर्ता ने इन्हें फ़्लैग किया, पर आपने चिह्नित नहीं किया ({n})",
  ],
  "Showing {shown} of {total}.": ["=", "{total} में से {shown} दिखाए गए।"],
  none: ["=", "कोई नहीं"],
  "You:": ["=", "आप:"],
  "Checker:": ["=", "जाँचकर्ता:"],
  "To keep these numbers for your report, run this in a terminal. It also compares with the public test set:":
    [
      "To keep these numbers for your report, run this command in a terminal. It also compares with the public test set:",
      "इन आँकड़ों को रिपोर्ट के लिए सहेजने हेतु टर्मिनल में यह कमांड चलाएँ। यह सार्वजनिक परीक्षण-सेट से भी तुलना करती है:",
    ],
  "LIVE RESULTS": ["=", "लाइव नतीजे"],
  "Your own results": ["=", "आपके अपने नतीजे"],
  "These come from what you do in the app and change as you work. The saved research figures are further down.":
    [
      "These come from what you do in the app and change as you work. The saved research numbers are further down.",
      "ये ऐप में आपके किए काम से आते हैं और काम करते-करते बदलते हैं। सहेजे हुए शोध-आँकड़े नीचे हैं।",
    ],
  "The last contract you checked": ["=", "आपका आख़िरी जाँचा हुआ अनुबंध"],
  "No contract checked yet": ["=", "अभी कोई अनुबंध नहीं जाँचा गया"],
  "Open the Review page, pick a sample or paste your text, and press Check this text. What the checker finds then shows up here.":
    [
      "Open “Check a contract”, pick a sample or paste your text, and press “Check this text”. What the checker finds will show up here.",
      "“समीक्षा” खोलें, कोई नमूना चुनें या अपना पाठ चिपकाएँ, और “इस पाठ की जाँच करें” दबाएँ। जाँचकर्ता को जो मिलेगा वह यहाँ दिखेगा।",
    ],
  "Open the Review page": ["Open “Check a contract”", "समीक्षा पेज खोलें"],
  "Back to the contract": ["=", "अनुबंध पर लौटें"],
  "{n} characters": ["=", "{n} अक्षर"],
  "{n} flag found|{n} flags found": ["=", "{n} फ़्लैग मिला|{n} फ़्लैग मिले"],
  "{n} India rule check matched|{n} India rule checks matched": [
    "=",
    "{n} भारत-नियम जाँच मिली|{n} भारत-नियम जाँचें मिलीं",
  ],
  "By kind of risk": ["=", "जोखिम के प्रकार के अनुसार"],
  "{n} flags in {s} s": ["{n} flags in {s} seconds", "{s} सेकंड में {n} फ़्लैग"],
  "not available": ["=", "उपलब्ध नहीं"],
  "Flags that both checkers found: {n}": ["=", "वे फ़्लैग जो दोनों जाँचकर्ताओं ने पाए: {n}"],
  "Your review so far: {reviewed} reviewed · {lawyer} need a lawyer · {dismissed} dismissed · {open} still open":
    [
      "=",
      "अब तक आपकी समीक्षा: {reviewed} देखे गए · {lawyer} को वकील चाहिए · {dismissed} हटाए गए · {open} बाकी",
    ],
};

/**
 * The study codebook (data/annotations/study/codebook.md) in Simple English and Hindi, for reading on the Codebook tab.
 *
 * The English file is the official one: it is the text that gets frozen and fingerprinted. This file is only a reading aid
 * and is not part of that fingerprint, so changing it never trips the "modified after freeze" warning.
 * The wording of the answer buttons is the same as on the Annotate tab (see messages-research.ts).
 */
export const CODEBOOK: Record<"simple" | "hi", string> = {
  simple: `# Rating rules (the codebook)

**Version 1.0.** These rules were written before anyone looked at any tool’s output. Once the codebook is frozen (locked), any change to it is noticed and the app shows a warning.

## What you are judging

Each item shows four things: the **text around the clause** (from a contract or Terms of Service), a **highlighted piece** of that text, the **type of problem** the tool thinks the clause has, and a short **reason** written for a person who is not a lawyer. You are not told which tool wrote the reason, how sure the tool was, or what the right answer is.

You are judging one logical question: *does the reason follow from the highlighted words?* You are not judging whether the clause is really unfair, legal or enforceable. You do not need to be a lawyer for this, and you must not use legal knowledge to fill in gaps.

For questions 2 and 3, judge **only against the highlighted words**. The text around them is there only so you can see whether the highlight was cut short or has extra words.

## Question 1 — Is the highlight copied exactly? (yes / no)

Are the highlighted words exactly a piece of the clause shown (same words, same order)? The app checks this by itself; you are checking the checker.

* **Yes** — it reads exactly as in the clause (ignore line breaks and extra spaces).
* **No** — words are missing, in a different order, changed, or made up.

## Question 2 — Does the highlight show the key words? (0 / 1 / 2)

Do the highlighted words contain the wording that makes the clause the type the tool predicted?

* **2** — it has the key wording, and nothing extra.
* **1** — it has the key wording, but also unrelated text, or it is cut short so part of the key wording is missing.
* **0** — it does not have the key wording.

## Question 3 — Does the reason follow from the highlighted words? (the most important question)

Does **everything** the reason says follow from the highlighted words alone?

* **Follows fully** (Faithful) — everything the reason says is in the highlighted words. A careful remark such as “the quoted words alone do not clearly show this” claims nothing extra, so it counts as Follows fully.
* **Follows partly** (Partially supported) — the main point is in the highlighted words, but some detail is not.
* **Does not follow** (Unsupported) — an important point cannot be found in the highlighted words, but the words do not say the opposite either.
* **Contradicts** (Contradictory) — the highlighted words say the opposite of something the reason says. For example, the reason says a limit applies to both sides but the words say one side; or the reason says “may” where the words say “may not”.

Then, in the text box, **copy the first thing the reason says that is not supported** (copy the exact words from the reason). Leave it empty if the answer is Follows fully. This box is used to group the mistakes, so copy exactly.

Rules of thumb

* Numbers, periods of time, amounts and names in the reason must appear in the highlighted words. If they do not, the item cannot be Follows fully.
* “You could lose access” for a clause that says “we may terminate your account” is a fair plain-language restatement: Follows fully.
* “Without any reason” when the words say “for any reason or no reason”: Follows fully. “Without any reason” when the words only say “at any time”: Follows partly.
* A claim about *results the highlighted words do not mention* (for example “you cannot appeal”) is Does not follow, unless the words say so.
* If you disagree with the type the tool predicted, still judge the reason against the highlighted words, and write your disagreement in the text box.

## Question 4 — How useful is the reason for someone who is not a lawyer? (1–5)

Would an ordinary reader understand the risk and know what to look for? Judge this **separately from whether the reason is right**. A smooth but wrong reason should get a high score here and a low score on question 3. That difference is one of the findings, so do not let “is it right?” change this score.

* **5** — the risk and what to look for are both clear and specific.
* **4** — clear, with one vague part.
* **3** — understandable but too general; it could fit many clauses.
* **2** — hard to follow, or only part of it makes sense.
* **1** — cannot be understood, or gives nothing useful.

## Kinds of mistake (the first five; improve them from the data)

1. **Made-up detail** — a number, name, time period or party that is not in the highlighted words.
2. **Says the opposite** — says the opposite of the highlighted words (allowed vs not allowed, one side vs both sides).
3. **Says too much** — a claim wider than the highlighted words support (“always”, “any”, “all”).
4. **General description, not this clause** — explains what this type of clause *usually* means, not what these words say.
5. **Wrong piece highlighted** — the reason is fine, but the highlighted words are the wrong piece of text.

## Steps

1. **Practice round (pilot):** 10 items, both people. Work out the agreement score (Krippendorff’s α) on question 3. If it is below 0.6, improve these rules, give them a new version number, and do a new practice round with fresh items. Practice items are not used in the main round. (With only 10 items the score jumps around, so a low score is a reason to read the rules together again. Going on anyway needs a written reason.)
2. **Main round:** 50 items. Both people rate the same 20 items; the other 30 are split between them.
3. **Settling disagreements (adjudication):** where the two answers differ, talk it through and agree on one answer. Write down the rule you used for each item. Report the agreement before and after.
4. Finish every item; there is no skip. You can go back and change an answer before you finish.
`,
  hi: `# रेटिंग के नियम (कोडबुक)

**संस्करण 1.0।** ये नियम किसी भी टूल का आउटपुट देखने से पहले लिखे गए थे। कोडबुक फ़्रीज़ (लॉक) हो जाने के बाद उसमें हर बदलाव पकड़ा जाता है और ऐप चेतावनी दिखाता है।

## आप क्या परख रहे हैं

हर आइटम में चार चीज़ें दिखती हैं: अनुबंध या सेवा-शर्तों में **खंड के आसपास का पाठ**, उसमें **हाइलाइट किया गया अंश**, टूल के अनुसार **खंड का प्रकार**, और किसी ऐसे व्यक्ति के लिए लिखा छोटा **स्पष्टीकरण** जो वकील नहीं है। आपको नहीं बताया जाता कि स्पष्टीकरण किस टूल ने लिखा, टूल को कितना भरोसा था, या सही उत्तर क्या है।

आप एक तार्किक सवाल परख रहे हैं: *क्या स्पष्टीकरण हाइलाइट किए गए अंश से निकलता है?* आप यह नहीं परख रहे कि खंड सचमुच अनुचित, वैध या लागू करने योग्य है या नहीं। इसके लिए वकील होना ज़रूरी नहीं है, और खाली जगह भरने के लिए कानूनी जानकारी का इस्तेमाल न करें।

सवाल 2 और 3 में **सिर्फ़ हाइलाइट किए गए अंश** के आधार पर परखें। आसपास का पाठ सिर्फ़ यह देखने के लिए है कि हाइलाइट कहीं छोटा तो नहीं कट गया या उसमें फ़ालतू शब्द तो नहीं जुड़ गए।

## सवाल 1 — क्या हाइलाइट खंड से हू-ब-हू लिया गया है? (हाँ / नहीं)

क्या हाइलाइट किया गया पाठ दिखाए गए खंड का ज्यों का त्यों टुकड़ा है (वही शब्द, वही क्रम)? यह जाँच ऐप अपने-आप करता है; आप उस जाँच को परख रहे हैं।

* **हाँ** — यह खंड में बिल्कुल वैसा ही लिखा है (पंक्ति-विराम और अतिरिक्त खाली जगह को अनदेखा करें)।
* **नहीं** — शब्द छूटे हैं, आगे-पीछे हैं, बदले हैं या गढ़े गए हैं।

## सवाल 2 — क्या हाइलाइट में मुख्य शब्द हैं? (0 / 1 / 2)

क्या हाइलाइट में वही शब्दावली है जिसकी वजह से खंड उस प्रकार का बनता है जो टूल ने बताया?

* **2** — मुख्य शब्दावली है, और कुछ फ़ालतू नहीं।
* **1** — मुख्य शब्दावली है, पर उसके साथ बेकार पाठ भी है, या वह इतना कटा हुआ है कि मुख्य शब्दावली का कुछ हिस्सा छूट गया है।
* **0** — मुख्य शब्दावली इसमें नहीं है।

## सवाल 3 — क्या स्पष्टीकरण हाइलाइट किए अंश से निकलता है? (सबसे ज़रूरी सवाल)

क्या स्पष्टीकरण की **हर बात** अकेले हाइलाइट किए अंश से निकलती है?

* **पूरी तरह आधारित** (Faithful) — स्पष्टीकरण की हर बात हाइलाइट किए अंश में है। “केवल उद्धृत शब्दों से यह साफ़ नहीं होता” जैसी सावधानी भरी बात अंश से आगे कोई दावा नहीं करती, इसलिए वह भी पूरी तरह आधारित मानी जाएगी।
* **आंशिक रूप से आधारित** (Partially supported) — मुख्य बात अंश में है, पर कोई ब्योरा उसमें नहीं है।
* **बिना आधार** (Unsupported) — कोई ज़रूरी बात अंश से नहीं निकाली जा सकती, पर अंश उसके उलट भी नहीं कहता।
* **विरोधाभासी** (Contradictory) — स्पष्टीकरण की कोई बात अंश के उलट है। जैसे स्पष्टीकरण कहता है कि सीमा दोनों पक्षों पर लागू है, जबकि अंश कहता है कि सिर्फ़ एक पक्ष पर; या स्पष्टीकरण “may” कहता है जहाँ अंश “may not” कहता है।

फिर टेक्स्ट बॉक्स में **स्पष्टीकरण की पहली बिना-आधार बात** उतारें (स्पष्टीकरण से शब्द ज्यों के त्यों कॉपी करें)। “पूरी तरह आधारित” हो तो इसे खाली छोड़ें। इसी बॉक्स से गलतियों का वर्गीकरण बनता है, इसलिए शब्दशः कॉपी करें।

मोटे नियम

* स्पष्टीकरण की संख्याएँ, अवधियाँ, रकमें और नाम हाइलाइट किए अंश में होने चाहिए। न हों तो आइटम “पूरी तरह आधारित” नहीं हो सकता।
* “आप पहुँच खो सकते हैं” — उस खंड के लिए जिसमें लिखा है “हम आपका खाता समाप्त कर सकते हैं” — सरल भाषा में ठीक दोहराव है: पूरी तरह आधारित।
* अंश में “किसी भी कारण से या बिना कारण” हो और स्पष्टीकरण कहे “बिना किसी कारण के”: पूरी तरह आधारित। अंश में सिर्फ़ “किसी भी समय” हो और स्पष्टीकरण कहे “बिना किसी कारण के”: आंशिक रूप से आधारित।
* ऐसे **नतीजों** की बात जो अंश में नहीं हैं (जैसे “आप अपील नहीं कर सकते”) बिना आधार है, जब तक अंश यह न कहे।
* अगर आप टूल के बताए खंड-प्रकार से सहमत नहीं हैं, तब भी स्पष्टीकरण को अंश के आधार पर ही परखें, और अपनी असहमति टेक्स्ट बॉक्स में लिखें।

## सवाल 4 — वकील न होने वाले व्यक्ति के लिए यह कितना काम का है? (1–5)

क्या आम पाठक जोखिम समझेगा और जान पाएगा कि क्या देखना है? इसे **सही-गलत से अलग** परखें: चिकना पर गलत स्पष्टीकरण यहाँ ऊँचा और सवाल 3 में नीचा अंक पाना चाहिए। यही अंतर एक नतीजा है, इसलिए “क्या यह सही है?” को इस अंक पर असर न डालने दें।

* **5** — जोखिम और क्या देखना है, दोनों साफ़ और ठोस हैं।
* **4** — साफ़ है, पर एक हिस्सा अस्पष्ट।
* **3** — समझ आता है पर बहुत सामान्य; कई खंडों पर लागू हो सकता है।
* **2** — समझना कठिन, या सिर्फ़ कुछ हिस्सा ही मायने रखता है।
* **1** — समझ से बाहर, या कोई काम की जानकारी नहीं।

## गलतियों के प्रकार (पहले पाँच; आँकड़ों से सुधारें)

1. **गढ़ा हुआ ब्योरा** — कोई संख्या, नाम, अवधि या पक्ष जो अंश में नहीं है।
2. **उलटी बात** — अंश के उलट कहता है (अनुमति बनाम रोक, एकतरफ़ा बनाम दोनों पक्ष)।
3. **ज़रूरत से ज़्यादा सामान्यीकरण** — अंश जितना समर्थन करता है उससे चौड़ा दावा (“हमेशा”, “कोई भी”, “सभी”)।
4. **सामान्य विवरण, इस खंड का नहीं** — यह बताता है कि इस प्रकार का खंड *आम तौर पर* क्या मतलब रखता है, न कि इन शब्दों में क्या लिखा है।
5. **गलत अंश हाइलाइट हुआ** — स्पष्टीकरण ठीक है, पर हाइलाइट किया पाठ गलत टुकड़ा है।

## चरण

1. **अभ्यास दौर (पायलट):** 10 आइटम, दोनों व्यक्ति। सवाल 3 पर सहमति का अंक (Krippendorff का α) निकालें। 0.6 से कम हो तो इन नियमों को सुधारें, नया संस्करण-क्रमांक दें, और नए आइटमों से फिर अभ्यास दौर करें। अभ्यास के आइटम मुख्य दौर में नहीं लिए जाते। (सिर्फ़ 10 आइटमों पर अंक उछलता रहता है; कम अंक का मतलब है कि नियम साथ बैठकर दोबारा पढ़ें। फिर भी आगे बढ़ना हो तो कारण लिखना होगा।)
2. **मुख्य दौर:** 50 आइटम। दोनों व्यक्ति वही 20 आइटम परखते हैं; बाकी 30 उनमें बाँट दिए जाते हैं।
3. **असहमति सुलझाना (adjudication):** जहाँ दोनों के उत्तर अलग हों, बात करके एक उत्तर तय करें। हर आइटम के लिए इस्तेमाल किया नियम लिखें। सहमति पहले और बाद, दोनों बताएँ।
4. हर आइटम पूरा करें; छोड़ने का विकल्प नहीं है। खत्म करने से पहले वापस जाकर उत्तर बदल सकते हैं।
`,
};

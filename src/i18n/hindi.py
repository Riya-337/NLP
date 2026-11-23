"""Hindi (हिन्दी): the same claims as templates.py, written once by hand in everyday Hindi.

Same contract as the English templates: the structure of every claim is fixed here and the specifics - amounts,
places, periods - come from the evidence span through `Facts` and are inserted verbatim (so the numbers a reader
sees are exactly the numbers in the contract). Common legal terms carry the English word in brackets because the
contract itself will be in English. The wording never states legality or enforceability.

NOT reviewed by a native speaker or a lawyer yet - the app says so on the Method page.
"""
from __future__ import annotations

import re
from typing import Callable

from src.explain.facts import Facts

Slots = tuple[str, str, str]

_DMG = {"indirect": "अप्रत्यक्ष", "incidental": "आकस्मिक", "consequential": "परिणामी", "special": "विशेष",
        "punitive": "दंडात्मक", "exemplary": "अनुकरणीय", "direct": "प्रत्यक्ष"}
_UNIT = {"day": "दिन", "week": "हफ़्ते", "month": "महीने", "year": "साल", "hour": "घंटे"}
_OBJ = (("polic", "नीतियों"), ("price", "कीमतों"), ("fee", "शुल्क"), ("feature", "सुविधाओं"), ("service", "सेवा"), ("content", "सामग्री"))
_PERIOD = re.compile(r"^(?:[\w-]+[- ])?\(?(\d+)\)? ?(calendar |business |working )?(day|week|month|year|hour)s?$", re.I)


def _dmg(text: str | None) -> str:
    return ", ".join(_DMG.get(w.strip(), w.strip()) for w in (text or "").split(",") if w.strip())


def _period(p: str | None) -> str | None:
    """'30 days' -> '30 दिन'; anything that is not a plain number + unit stays exactly as written in the contract."""
    if not p:
        return p
    m = _PERIOD.match(p.strip())
    if not m:
        return p
    unit = "कार्य-दिवस" if (m.group(2) or "").strip() in ("business", "working") else _UNIT[m.group(3).lower()]
    return f"{m.group(1)} {unit}"


def _obj(q: str | None) -> str:
    q = (q or "").lower()
    return next((hi for stem, hi in _OBJ if q.startswith(stem)), "शर्तों")


def _when(f: Facts) -> str:
    out = " कभी भी" if f.has("any_time") else ""
    if f.has("any_reason"):
        out += " किसी भी कारण से (या बिना कारण)"
    elif f.has("discretion"):
        out += " अपनी मर्ज़ी से"
    return out


def limitation_of_liability(f: Facts) -> Slots:
    dmg, cap, neg = f.damages(), f.money() if f.has("cap") else None, f.has("negligence")
    if f.has("not_liable"):
        says = "कंपनी कहती है कि" + (f" {_dmg(dmg)} नुकसान के लिए" if dmg else " किसी नुकसान या चोट के लिए") + " वह ज़िम्मेदार नहीं है" + (", भले ही गलती उसी की हो।" if neg else "।")
    elif f.has("as_is"):
        says = "सेवा जैसी है वैसी ही दी जा रही है; कंपनी यह वादा नहीं करती कि वह ठीक से चलेगी।"
    else:
        says = "कंपनी इस पर सीमा लगाती है कि कुछ गलत होने पर उसे कितना भुगतान करना होगा।"
    if cap:
        says = says.rstrip("।") + f", और वह ज़्यादा से ज़्यादा {cap} तक ही भुगतान करेगी।"
    elif f.has("cap"):
        says = says.rstrip("।") + ", और उसके भुगतान की एक ऊपरी सीमा तय है।"
    why = ("अगर सेवा की वजह से आपका डेटा या पैसा चला जाता है, तो आप उसे वापस माँग नहीं पाएँगे।" if f.has("lost")
           else "अगर आपको नुकसान होता है, तो आपको अपना नुकसान वापस नहीं मिल पाएगा, या बहुत थोड़ा ही मिलेगा।")
    look = "देखें कि कंपनी अपनी ही लापरवाही या गलती के लिए ज़िम्मेदार रहती है या नहीं, और सीमा कहीं सिर्फ़ दिखावे की रकम तो नहीं है।"
    return says, why, look


def unilateral_termination(f: Facts) -> Slots:
    what = "आपका खाता बंद" if f.has("account") and not f.has("any_time") else "आपकी सेवा रोक या बंद"
    says = f"कंपनी कहती है कि वह{_when(f)} {what} कर सकती है" + (", और इसके लिए आपको पहले बताना भी ज़रूरी नहीं है।" if f.has("no_notice") else "।")
    why = ("आपको बहुत कम या बिना चेतावनी के अपने खाते और उससे जुड़ी हर चीज़ तक पहुँच खोनी पड़ सकती है।" if f.has("no_notice", "any_reason", "discretion")
           else "अगर कंपनी सेवा बंद करने का फ़ैसला कर ले, तो आप सेवा तक पहुँच खो सकते हैं।")
    period = _period(f.period()) if f.has("notice") else None
    look = (f"पाठ में {period} का ज़िक्र है; देखें कि यह अवधि किस चीज़ की है। साथ ही साफ़ कारण और रिफ़ंड या अपील का तरीका भी देखें।" if period
            else "देखें कि पहले से सूचना की अवधि है या नहीं, कारण साफ़ लिखे हैं या नहीं, और अपील या रिफ़ंड का तरीका है या नहीं।")
    return says, why, look


def unilateral_change(f: Facts) -> Slots:
    says = f"कंपनी कहती है कि वह{_when(f)} {_obj(f.quote('terms_obj'))} को बदल सकती है"
    says += ", और इसके लिए आपको पहले बताना ज़रूरी नहीं है।" if f.has("no_notice") else (", और इसके लिए कोई न कोई सूचना देगी।" if f.has("notice") else "।")
    why = ("आपके जुड़ने के बाद भी नियम बदल सकते हैं, और सेवा का इस्तेमाल जारी रखना उन्हें मान लेना माना जा सकता है।" if f.has("continued_use")
           else "आपके जुड़ने के बाद भी नियम बदल सकते हैं, और हो सकता है आपको आपत्ति करने का मौका न मिले।")
    period = _period(f.period()) if f.has("notice") else None
    look = (f"पाठ में {period} का ज़िक्र है; देखें कि यह किस पर लागू होता है। " if period else "") + \
        "देखें कि बदलाव से पहले सूचना मिलती है या नहीं, बदलाव के बाद सेवा छोड़ने का अधिकार है या नहीं, और क्या-क्या बदला जा सकता है इसकी कोई सीमा है या नहीं।"
    return says, why, look


def content_removal(f: Facts) -> Slots:
    says = f"कंपनी कहती है कि वह{_when(f)} आपकी सामग्री हटा सकती है" + (", और इसकी पूर्व सूचना नहीं देगी।" if f.has("no_notice") else "।")
    why = "आपकी डाली हुई या सहेजी हुई चीज़ें गायब हो सकती हैं, और यह फ़ैसला कंपनी अकेले करती है।" + ("" if f.has("appeal") else " उद्धृत शब्दों में अपील का कोई ज़िक्र नहीं है।")
    look = "देखें कि हटाने से पहले चेतावनी, कारण, अपील का तरीका और अपनी सामग्री डाउनलोड करने का मौका मिलता है या नहीं।"
    return says, why, look


def contract_by_using(f: Facts) -> Slots:
    return ("पाठ कहता है कि सेवा का इस्तेमाल करते ही आप इन शर्तों से सहमत माने जाते हैं।",
            "बिना \"मैं सहमत हूँ\" पर क्लिक किए भी आप इन शर्तों से बँध सकते हैं।",
            "देखें कि \"मैं सहमत हूँ\" का साफ़ कदम है या नहीं, शर्तें पहले पढ़ने का मौका है या नहीं, और मना करके सेवा छोड़ने का तरीका है या नहीं।")


def choice_of_law(f: Facts) -> Slots:
    place = f.place()
    says = f"पाठ कहता है कि अनुबंध पर {place} का क़ानून लागू होगा।" if place else "पाठ कहता है कि अनुबंध पर किसी तय जगह का क़ानून लागू होगा।"
    return (says, "किसी भी विवाद का फ़ैसला उसी जगह के नियमों से होगा, जो आपके लिए अनजान या आपके अपने क़ानून से कम फ़ायदेमंद हो सकते हैं।",
            "देखें कि क्या आपके स्थानीय उपभोक्ता अधिकार सुरक्षित रखे गए हैं, और चुनी गई जगह वही है जहाँ आप रहते हैं या नहीं।")


def jurisdiction(f: Facts) -> Slots:
    place = f.place()
    says = (f"पाठ कहता है कि विवाद {place} की अदालतों में ही जाएँगे" if place else "पाठ कहता है कि विवाद किसी तय जगह की अदालतों में ही जाएँगे") + (", और सिर्फ़ उन्हीं अदालतों में।" if f.has("exclusive") else "।")
    return (says, "अपना दावा करने या उसका जवाब देने के लिए आपको वहाँ जाना, या वहाँ वकील करना पड़ सकता है।",
            "देखें कि क्या आप अपने शहर में मुकदमा कर सकते हैं, और छोटे दावों या ऑनलाइन विकल्प हैं या नहीं।")


def arbitration(f: Facts) -> Slots:
    says = "पाठ कहता है कि विवाद अदालत में नहीं, बल्कि " + ("बाध्यकारी " if f.has("binding") else "") + "मध्यस्थता (arbitration) से सुलझाए जाएँगे"
    says += f", {f.quote('arb_rules')} के नियमों के तहत" if f.has("arb_rules") else ""
    says += ", और आप सामूहिक मुकदमे का अधिकार छोड़ देते हैं।" if f.has("class_waiver") else "।"
    why = "आप अदालत जाने या समूह में मुकदमा करने का अधिकार खो सकते हैं, और उसकी जगह मध्यस्थ के नियम और खर्च लागू होंगे।"
    period = _period(f.period()) if f.has("opt_out") else None
    look = (f"पाठ में इससे बाहर निकलने (opt-out) का ज़िक्र है{f' ({period})' if period else ''}; देखें कि इसका इस्तेमाल कैसे करना है। यह भी देखें कि फ़ीस कौन भरेगा।" if f.has("opt_out")
            else "देखें कि इससे बाहर निकलने की कोई समय-सीमा है या नहीं, फ़ीस कौन भरेगा, और छोटे दावों की अदालत का रास्ता खुला है या नहीं।")
    return says, why, look


def cap_on_liability(f: Facts) -> Slots:
    cap = f.money()
    return ("अनुबंध यह सीमित करता है कि समझौता तोड़ने पर किसी पक्ष को कितना भुगतान करना होगा" + (f", यानी {cap} तक।" if cap else "।"),
            "आपको जो रकम वापस मिल सकती है वह सीमित हो सकती है, चाहे आपका असली नुकसान उससे बड़ा हो।",
            "देखें कि सीमा के कोई अपवाद हैं (जैसे धोखाधड़ी) या नहीं, और यह दोनों पक्षों पर बराबर लागू होती है या नहीं।")


def uncapped_liability(f: Facts) -> Slots:
    dmg = f.damages()
    return ("अनुबंध कहता है कि एक पक्ष की ज़िम्मेदारी की कोई सीमा नहीं है" + (f", जिसमें {_dmg(dmg)} नुकसान भी शामिल हैं।" if dmg else "।"),
            "ज़िम्मेदार पक्ष को दावे की पूरी रकम चुकानी पड़ सकती है, बिना किसी ऊपरी सीमा के।",
            "देखें कि यह किस पक्ष पर लागू है, और दूसरे पक्ष की ज़िम्मेदारी सीमित है या नहीं।")


def liquidated_damages(f: Facts) -> Slots:
    amt = f.money()
    return ("अनुबंध में" + (f" {amt} का" if amt else " एक") + " तय भुगतान लिखा है, जो समझौता तोड़ने या जल्दी ख़त्म करने पर देना होगा।",
            "असली नुकसान कम होने पर भी किसी पक्ष को वही तय रकम देनी पड़ सकती है।",
            "देखें कि भुगतान किस बात पर लगता है और यह दोनों पक्षों पर लागू होता है या नहीं।")


def termination_for_convenience(f: Facts) -> Slots:
    p = _period(f.period()) if f.has("notice") or f.has("period") else None
    return ("कोई भी पक्ष बिना कारण बताए अनुबंध ख़त्म कर सकता है" + (f", इसके लिए {p} की सूचना देनी होगी।" if p else "।"),
            "सौदा जल्दी ख़त्म हो सकता है, जिससे आप पर खर्च का बोझ रह सकता है या आपके पास आपूर्तिकर्ता या ग्राहक नहीं बचेगा।",
            "देखें कि नोटिस की अवधि क्या है, यह अधिकार दोनों पक्षों को है या नहीं, और बाहर निकलने पर कौन-सा भुगतान देना होगा।")


def change_of_control(f: Facts) -> Slots:
    return ("किसी पक्ष के विलय, बिक्री या मालिकाना बदलने पर अनुबंध के तहत कुछ अधिकार लागू हो जाते हैं" + (", जैसे सहमति लेना ज़रूरी होना।" if f.has("consent") else "।"),
            "एक तरफ़ बदलाव होने से दूसरा पक्ष सौदा ख़त्म कर सकता है या उसे रोक सकता है।",
            "देखें कि अधिकार किसके पास है, कितनी सूचना चाहिए, और यह कब तक चलता है।")


def anti_assignment(f: Facts) -> Slots:
    return ("कोई पक्ष अनुबंध किसी और को" + (" सहमति के बिना" if f.has("consent") else " आसानी से") + " नहीं सौंप सकता।",
            "आप अनुबंध में बँधे रह सकते हैं, या अपना कारोबार बेचने या नया रूप देने के लिए आपको मंज़ूरी लेनी पड़ सकती है।",
            "देखें कि क्या सहमति बिना वजह रोकी जा सकती है, और सहयोगी कंपनियों या कारोबार की बिक्री के लिए छूट है या नहीं।")


def ip_ownership_assignment(f: Facts) -> Slots:
    return ("अनुबंध के तहत बनाया गया काम या बौद्धिक संपदा (intellectual property) दूसरे पक्ष को सौंप दी जाती है।",
            "जो आप बनाते हैं या जिसके लिए पैसे देते हैं, उसके मालिक आप शायद न रहें।",
            "देखें कि पहले से आपके पास मौजूद चीज़ों को छूट दी गई है या नहीं, और आपको उसका लाइसेंस वापस मिलता है या नहीं।")


def non_compete(f: Facts) -> Slots:
    p = _period(f.period())
    return ("कोई पक्ष" + (f" {p} तक" if p else "") + " दूसरे पक्ष से प्रतिस्पर्धा नहीं कर सकता" + (", तय क्षेत्र में।" if f.has("geography") else "।"),
            "अपने क्षेत्र में काम करने या दूसरों के साथ काम करने की आपकी आज़ादी सीमित हो सकती है।",
            "देखें कि रोक कितने समय और कितने बड़े क्षेत्र के लिए है, और अनुबंध ख़त्म होने के साथ यह ख़त्म होती है या नहीं।")


def exclusivity(f: Facts) -> Slots:
    return ("कोई पक्ष इन सामानों या सेवाओं के लिए सिर्फ़ दूसरे पक्ष से ही लेन-देन कर सकता है।",
            "आप बँध सकते हैं और दूसरे आपूर्तिकर्ताओं या ग्राहकों के साथ काम नहीं कर पाएँगे।",
            "देखें कि अपवाद हैं या नहीं, दूसरे पक्ष पर कम से कम क्या ज़िम्मेदारियाँ हैं, और वह चूके तो निकलने का रास्ता है या नहीं।")


def most_favored_nation(f: Facts) -> Slots:
    return ("एक पक्ष को वादा मिलता है कि उसे किसी और को मिलने वाली शर्तों से कम अच्छी शर्तें नहीं मिलेंगी।",
            "इससे दूसरे ग्राहकों को बेहतर सौदा देने की आपकी आज़ादी सीमित हो सकती है।",
            "देखें कि यह किन कीमतों पर लागू होता है, इसकी जाँच कैसे होती है, और उल्लंघन पर क्या जुर्माना है।")


def minimum_commitment(f: Facts) -> Slots:
    amt = f.money()
    return ("किसी पक्ष को कम से कम एक न्यूनतम मात्रा ख़रीदनी या उसका भुगतान करना होगा" + (f" ({amt})" if amt else "") + "।",
            "आपको ज़रूरत कम होने पर भी न्यूनतम रकम चुकानी होगी।",
            "देखें कि कम ख़रीदने पर क्या होता है, समायोजन का अधिकार है या नहीं, और दूसरा पक्ष माल न दे सके तो क्या होगा।")


def audit_rights(f: Facts) -> Slots:
    p = _period(f.period()) if f.has("notice") else None
    return ("कोई पक्ष दूसरे पक्ष के रिकॉर्ड या जगहों की जाँच कर सकता है" + (f", इसके लिए {p} की सूचना देनी होगी।" if p else "।"),
            "दूसरा पक्ष आपके खाते देख सकता है, और जाँच में जो मिले उससे अतिरिक्त भुगतान करना पड़ सकता है।",
            "देखें कि जाँच कितनी बार हो सकती है, कितनी सूचना दी जाएगी, रिकॉर्ड की गोपनीयता कैसे रहेगी और खर्च कौन उठाएगा।")


TEMPLATES: dict[str, Callable[[Facts], Slots]] = {
    "Limitation of liability": limitation_of_liability, "Unilateral termination": unilateral_termination, "Unilateral change": unilateral_change,
    "Content removal": content_removal, "Contract by using": contract_by_using, "Choice of law": choice_of_law, "Jurisdiction": jurisdiction,
    "Arbitration": arbitration, "Cap On Liability": cap_on_liability, "Uncapped Liability": uncapped_liability, "Liquidated Damages": liquidated_damages,
    "Termination For Convenience": termination_for_convenience, "Change Of Control": change_of_control, "Anti-Assignment": anti_assignment,
    "Ip Ownership Assignment": ip_ownership_assignment, "Non-Compete": non_compete, "Exclusivity": exclusivity,
    "Most Favored Nation": most_favored_nation, "Minimum Commitment": minimum_commitment, "Audit Rights": audit_rights,
}


def hedged(display: str) -> Slots:
    return (f"इसे “{display}” के रूप में चिह्नित किया गया है, लेकिन सिर्फ़ उद्धृत शब्दों से यह साफ़ नहीं दिखता।",
            "अगर यह लागू होता है, तो यह जोखिम या नियंत्रण दूसरे पक्ष की ओर झुका सकता है।",
            "इस चिह्न पर भरोसा करने से पहले इस उद्धरण के आसपास की पूरी धारा पढ़ें।")


def generic(label: str, definition: str) -> Slots:
    return (f"ये शब्द इस पैटर्न से मेल खाते हैं: {definition}", "यह जोखिम या नियंत्रण दूसरे पक्ष की ओर झुका सकता है।",
            "पूरी धारा पढ़ें और सीमाएँ, अपवाद और सूचना की शर्तें देखें।")

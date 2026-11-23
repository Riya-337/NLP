"""Names, one-line definitions and family blurbs in Simple English and Hindi.

Anything missing here falls back to the English original - a gap shows as English, never as a blank or a guess.
"""
from __future__ import annotations

LABELS = {
    "simple": {
        "Limitation of liability": "Company limits what it owes you", "Unilateral termination": "Company can end your account",
        "Unilateral change": "Company can change the rules", "Content removal": "Company can remove your content",
        "Contract by using": "You agree just by using it", "Choice of law": "Another place's laws apply",
        "Jurisdiction": "Disputes go to a set court", "Arbitration": "Private arbitration, not court",
        "Cap On Liability": "Limit on what a side must pay", "Uncapped Liability": "No limit on what a side owes",
        "Liquidated Damages": "Fixed payment if the deal breaks", "Termination For Convenience": "Either side can quit without a reason",
        "Change Of Control": "A sale or merger gives special rights", "Anti-Assignment": "Contract cannot be passed on",
        "Ip Ownership Assignment": "Your work goes to the other side", "Non-Compete": "Ban on competing",
        "Exclusivity": "Must deal with one side only", "Most Favored Nation": "Best-terms promise",
        "Minimum Commitment": "Minimum you must buy or pay", "Audit Rights": "Right to check records",
    },
    "hi": {
        "Limitation of liability": "ज़िम्मेदारी पर सीमा", "Unilateral termination": "एकतरफ़ा खाता बंद करना",
        "Unilateral change": "एकतरफ़ा बदलाव", "Content removal": "सामग्री हटाना",
        "Contract by using": "इस्तेमाल से ही सहमति", "Choice of law": "लागू क़ानून का चुनाव",
        "Jurisdiction": "अदालत का क्षेत्राधिकार", "Arbitration": "मध्यस्थता (arbitration)",
        "Cap On Liability": "ज़िम्मेदारी की अधिकतम सीमा", "Uncapped Liability": "असीमित ज़िम्मेदारी",
        "Liquidated Damages": "तय हर्जाना (liquidated damages)", "Termination For Convenience": "बिना कारण अनुबंध ख़त्म करना",
        "Change Of Control": "नियंत्रण या मालिकाने में बदलाव", "Anti-Assignment": "अनुबंध आगे सौंपने पर रोक",
        "Ip Ownership Assignment": "बौद्धिक संपदा का हस्तांतरण", "Non-Compete": "प्रतिस्पर्धा पर रोक (non-compete)",
        "Exclusivity": "विशेष सौदा (exclusivity)", "Most Favored Nation": "सबसे अनुकूल शर्तें (MFN)",
        "Minimum Commitment": "न्यूनतम ख़रीद या भुगतान की बाध्यता", "Audit Rights": "जाँच (ऑडिट) का अधिकार",
    },
}

DEFS = {
    "simple": {
        "Limitation of liability": "The company says it is not responsible, or only partly responsible, if you lose something or are harmed, even if the mistake is its own.",
        "Unilateral termination": "The company can stop your service or close your account when it wants, often for unclear reasons and often without warning you.",
        "Unilateral change": "The company can change the terms or the service when it wants, often without telling you or asking you.",
        "Content removal": "The company can delete or change what you posted when it wants, often without warning or a reason.",
        "Contract by using": "You are tied to the terms just by using the service, without clicking \"I agree\".",
        "Choice of law": "The contract follows the law of one named place (usually the company's), not the law where you live.",
        "Jurisdiction": "Disputes must go to the courts of one named place (usually the company's), not where you live.",
        "Arbitration": "Disputes must be settled by arbitration, not in court. It is often final, and you may give up group cases.",
    },
    "hi": {
        "Limitation of liability": "कंपनी कहती है कि नुकसान या चोट के लिए वह ज़िम्मेदार नहीं है, या सिर्फ़ थोड़ी ज़िम्मेदार है, चाहे गलती उसी की हो।",
        "Unilateral termination": "कंपनी जब चाहे आपकी सेवा रोक सकती है या खाता बंद कर सकती है, अक्सर अस्पष्ट कारणों से और बिना चेतावनी के।",
        "Unilateral change": "कंपनी जब चाहे शर्तें या सेवा बदल सकती है, अक्सर आपको बताए या आपसे पूछे बिना।",
        "Content removal": "कंपनी जब चाहे आपकी डाली हुई सामग्री हटा या बदल सकती है, अक्सर बिना चेतावनी या कारण बताए।",
        "Contract by using": "सेवा का इस्तेमाल करते ही आप शर्तों से बँध जाते हैं, \"मैं सहमत हूँ\" पर क्लिक किए बिना।",
        "Choice of law": "अनुबंध पर किसी एक तय जगह (अक्सर कंपनी की) का क़ानून लागू होता है, आपके रहने की जगह का नहीं।",
        "Jurisdiction": "विवाद किसी एक तय जगह (अक्सर कंपनी की) की अदालतों में जाने चाहिए, आपके रहने की जगह की नहीं।",
        "Arbitration": "विवाद अदालत में नहीं, मध्यस्थता (arbitration) से सुलझाए जाएँगे। यह अक्सर अंतिम होती है, और आप सामूहिक मुकदमे का अधिकार छोड़ सकते हैं।",
    },
}

FAMILIES = {
    "simple": {
        "liability_shifting": {"name": "Cost shifted to you", "blurb": "Puts the cost of harm, faults or broken promises on you."},
        "exit_restriction": {"name": "Hard to leave", "blurb": "Lets the other side end the deal its way, or makes it hard for you to leave."},
        "unilateral_power": {"name": "One-sided power", "blurb": "Lets the other side change the rules, remove your content, or bind you by default."},
        "dispute_capture": {"name": "Disputes on their terms", "blurb": "Decides where, under which law and by whom disputes are settled."},
        "rights_transfer": {"name": "Your rights moved", "blurb": "Moves or limits your rights: ideas, licences, competing, dealing with others."},
        "obligation_expansion": {"name": "More duties for you", "blurb": "Adds duties for you: minimums, checks, price promises."},
    },
    "hi": {
        "liability_shifting": {"name": "ज़िम्मेदारी का बोझ आप पर", "blurb": "नुकसान, खराबी या समझौता टूटने का खर्च आप पर डालता है।"},
        "exit_restriction": {"name": "बाहर निकलना मुश्किल", "blurb": "दूसरे पक्ष को अपनी शर्तों पर सौदा ख़त्म करने देता है, या आपके लिए बाहर निकलना मुश्किल करता है।"},
        "unilateral_power": {"name": "एकतरफ़ा अधिकार", "blurb": "दूसरे पक्ष को नियम बदलने, आपकी सामग्री हटाने, या आपको अपने-आप बाँध देने का हक़ देता है।"},
        "dispute_capture": {"name": "विवाद उनकी शर्तों पर", "blurb": "तय करता है कि विवाद कहाँ, किस क़ानून से और किसके द्वारा सुलझेंगे।"},
        "rights_transfer": {"name": "आपके अधिकार सौंपना", "blurb": "आपके अधिकारों को सौंपता या सीमित करता है: बौद्धिक संपदा, लाइसेंस, प्रतिस्पर्धा, विशेष सौदे।"},
        "obligation_expansion": {"name": "आपकी ज़िम्मेदारियाँ बढ़ना", "blurb": "आपकी ज़िम्मेदारियाँ बढ़ाता है: न्यूनतम ख़रीद, जाँच, कीमत की गारंटी।"},
    },
}

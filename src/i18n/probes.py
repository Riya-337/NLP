"""One probe span per explanation template, rich in the facts each template can use (amounts, periods, places,
qualifiers). Shared by the tests and by the machine-translation evaluation (which compares its output with the
hand-written Hindi rendered from the same spans)."""

SPANS = {
    "Limitation of liability": "To the maximum extent permitted by law, the Company shall not be liable for any indirect, incidental or consequential loss, including loss of data or profit, even for its own negligence, and its aggregate liability shall not exceed Rs. 1,000.",
    "Unilateral termination": "We may suspend or terminate your account at any time and for any reason, in our sole discretion, without prior notice, or on 30 days written notice.",
    "Unilateral change": "We may modify these terms and the prices at any time at our sole discretion, with 15 days notice, and your continued use constitutes acceptance.",
    "Content removal": "We may remove or delete any content you post at any time, for any reason, without notice, and we have no obligation to restore it.",
    "Contract by using": "By using or accessing the service you agree to be bound by these terms.",
    "Choice of law": "These terms are governed by the laws of the State of California.",
    "Jurisdiction": "Any dispute shall be brought exclusively in the courts of Bengaluru.",
    "Arbitration": "Any dispute shall be resolved by binding arbitration under AAA rules, and you waive any right to a class action; you may opt out within 30 days.",
    "Cap On Liability": "Total liability shall not exceed INR 5 lakh in aggregate.",
    "Uncapped Liability": "Liability for indirect and consequential damages shall be unlimited.",
    "Liquidated Damages": "The Contractor shall pay liquidated damages of Rs. 5,000 per day of delay.",
    "Termination For Convenience": "Either party may terminate this agreement for convenience upon 60 days notice.",
    "Change Of Control": "A change of control of the Supplier requires the prior written consent of the Buyer.",
    "Anti-Assignment": "Neither party may assign this agreement without prior written consent.",
    "Ip Ownership Assignment": "All inventions and work product created hereunder shall be owned by the Client and are hereby assigned.",
    "Non-Compete": "The Consultant shall not compete with the Company for two years in the territory.",
    "Exclusivity": "The Distributor shall be the sole and exclusive distributor and shall buy only from the Supplier.",
    "Most Favored Nation": "The Customer shall receive most favored pricing no less favorable than any other customer.",
    "Minimum Commitment": "The Buyer shall purchase at least $100,000 of goods each year.",
    "Audit Rights": "The Company may audit the Supplier's books and records on 10 days notice.",
}

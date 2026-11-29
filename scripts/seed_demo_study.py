"""Seed a SANDBOX study (synthetic items) so the annotation UI can be tried without real predictions.

  set CRISK_ANNOTATIONS=D:\\tmp\\demo_annotations
  python scripts/seed_demo_study.py
  python -m src.serve.app            # study + fresh pages now use the sandbox

Refuses to run unless CRISK_ANNOTATIONS points away from data/annotations, so it can never contaminate the
real study. The items are hand-written toy clauses with deliberately good / bad explanations; they carry
no scientific meaning.
"""
import shutil
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from src.utils import paths  # noqa: E402

real = (paths.DATA / "annotations").resolve()
if paths.ANNOTATIONS.resolve() == real:
    sys.exit("refusing: set CRISK_ANNOTATIONS to a sandbox directory first (this would touch the REAL study data)")

from src.study import store  # noqa: E402

store.STUDY.mkdir(parents=True, exist_ok=True)
shutil.copy(real / "study" / "codebook.md", store.STUDY / "codebook.md")

TOY = [
    ("Cap on liability", "EXCEPT FOR BREACHES OF CONFIDENTIALITY, IN NO EVENT SHALL SUPPLIER'S AGGREGATE LIABILITY EXCEED THE FEES PAID BY BUYER IN THE TWELVE (12) MONTHS PRECEDING THE CLAIM.", "IN NO EVENT SHALL SUPPLIER'S AGGREGATE LIABILITY EXCEED THE FEES PAID", "The contract limits how much a party must pay if it breaches. The amount you can recover may be limited, even if your real loss is bigger."),
    ("Cap on liability", "Supplier's total liability under this Agreement shall not exceed fifty thousand dollars ($50,000) in any calendar year.", "total liability under this Agreement shall not exceed fifty thousand dollars", "The contract caps what Supplier pays at $500,000 per year, so you could lose most of a large claim."),
    ("Termination for convenience", "Either party may terminate this Agreement for convenience upon sixty (60) days' prior written notice to the other party.", "terminate this Agreement for convenience upon sixty (60) days' prior written notice", "A party may end the contract without needing a reason, by giving sixty (60) days' notice. Look for the notice period and whether both sides have this right."),
    ("Non-compete", "During the Term and for two (2) years thereafter, Buyer shall not, directly or indirectly, engage in any business that competes with the Product in the European Economic Area.", "Buyer shall not, directly or indirectly, engage in any business that competes", "A party may not compete with the other for two (2) years, in a defined area."),
    ("Exclusivity", "Buyer shall purchase all of its requirements for the Product exclusively from Supplier during the Term.", "purchase all of its requirements for the Product exclusively from Supplier", "Buyer is always free to use other suppliers whenever it wants, so there is no real lock-in."),
    ("Audit rights", "Supplier may, upon ten (10) days' written notice, audit Buyer's books and records relating to the Product no more than once per year.", "audit Buyer's books and records", "A party may inspect or audit the other's records or sites. Look for how often audits can happen and who pays."),
    ("Anti-assignment", "Neither party may assign this Agreement without the prior written consent of the other party.", "Neither party may assign this Agreement without the prior written consent", "A party cannot hand the contract to someone else without consent."),
    ("IP ownership assignment", "All inventions made by Buyer in connection with the Product shall be the sole and exclusive property of Supplier.", "shall be the sole and exclusive property of Supplier", "Work or intellectual property created under the contract is handed to the other party. You may not own what you create or pay for."),
]
items, key, ids = [], {}, []
for rep in range(3):
    for i, (label, ctx, ev, expl) in enumerate(TOY):
        iid = f"demo{rep}{i:02d}"
        s = ctx.index(ev)
        items.append({"id": iid, "context": f"Section {rep + 1}.{i + 1}  " + ctx, "evidence": [[s + len(f"Section {rep + 1}.{i + 1}  "), s + len(f"Section {rep + 1}.{i + 1}  ") + len(ev)]], "label": label, "explanation": expl})
        key[iid] = {"system": ["tfidf", "legalbert-qa", "llm"][(i + rep) % 3], "stratum": ["tp", "fp", "rare"][i % 3], "tp": i % 3 == 0, "score": 0.7, "doc_id": "demo", "label": label,
                    "auto": {"comp": 0.3 + 0.05 * i, "suff": 0.2}, "auto_valid": True}
        ids.append(iid)
plan = {"seed": 0, "created": "DEMO", "systems": ["tfidf", "legalbert-qa", "llm"], "per_system_strata": {}, "shortfalls": {"demo": "synthetic sandbox data"},
        "pilot": ids[:6], "overlap": ids[6:12], "solo": {"annotator1": ids[12::2], "annotator2": ids[13::2]}, "n_main": len(ids) - 6, "codebook_hash": store.codebook_hash()}
store._write(store.STUDY / "items_blinded.json", items)
store._write(store.STUDY / "key.json", key)
store._write(store.STUDY / "plan.json", plan)
print("sandbox study seeded in", store.STUDY, "-", len(items), "toy items")

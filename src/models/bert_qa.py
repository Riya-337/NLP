"""System B on CUAD - extractive QA (SQuAD-2.0 style), one question per category.

Follows the original CUAD setup: the Atticus category DESCRIPTION (not the bare label) is the
question; the contract is cut into 512-token windows with step 256; start/end heads with a null
answer (CLS). The null threshold is the lever that moves AUPR, so candidates are scored as
    s_start + s_end - (null_start + null_end)
and the threshold is swept on dev - the whole precision/recall curve is kept, not one point.

Training negatives are sub-sampled at a fixed ratio from the SAME documents that contain
positives for the category (ratio is a first-class hyper-parameter), because training on every
window of every contract is neither affordable nor useful.

Windowing is done by hand over a single tokenisation of each contract, so character offsets are
exact (offset_mapping of the fast tokeniser) and a contract is never re-tokenised per question.
"""
from __future__ import annotations

import bisect
import json
import math
import time
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Mapping, Sequence

import numpy as np
import torch
from transformers import AutoModelForQuestionAnswering, AutoTokenizer, get_linear_schedule_with_warmup

from src.data.cuad import CuadDoc, category_questions
from src.data.labels import CUAD_RISK_SUBSET
from src.models.bert import CHECKPOINTS, DEVICE
from src.utils.proc import lower_priority
from src.utils.seed import seed_everything


@dataclass
class QACfg:
    arch: str = "legalbert"
    lr: float = 3e-5
    epochs: int = 2
    max_len: int = 512
    step: int = 256
    batch: int = 8
    accum: int = 4
    neg_ratio: float | None = 10.0  # negatives per positive window; None = all windows of positive docs
    seed: int = 42
    warmup: float = 0.06
    max_answer_tokens: int = 400
    categories: tuple[str, ...] = tuple(CUAD_RISK_SUBSET)
    max_train_windows: int | None = None  # hard cap for smoke tests / compute-bound runs

    @property
    def checkpoint(self) -> str:
        return CHECKPOINTS[self.arch]


@dataclass
class DocTokens:
    ids: np.ndarray  # (n,) int32 wordpiece ids, no specials
    offs: np.ndarray  # (n,2) int32 char offsets into the RAW text


def tokenize_doc(tok, text: str) -> DocTokens:
    enc = tok(text, add_special_tokens=False, return_offsets_mapping=True, truncation=False, verbose=False)
    return DocTokens(np.asarray(enc["input_ids"], dtype=np.int32), np.asarray(enc["offset_mapping"], dtype=np.int32).reshape(-1, 2))


def window_starts(n: int, W: int, step: int) -> list[int]:
    out, s = [], 0
    while True:
        out.append(s)
        if s + W >= n:
            break
        s += step
    return out


def char_to_tok(d: DocTokens, a: int, b: int) -> tuple[int, int] | None:
    """Inclusive token range covering chars [a, b)."""
    if len(d.ids) == 0:
        return None
    i = int(np.searchsorted(d.offs[:, 1], a, side="right"))
    j = int(np.searchsorted(d.offs[:, 0], b, side="left")) - 1
    if i >= len(d.ids) or j < i:
        return None
    return i, min(j, len(d.ids) - 1)


@dataclass
class Item:
    doc: int
    cat: int
    w0: int
    tgt: tuple[int, int] | None  # window-relative context-token indices, or None = null


def build_items(docs: Sequence[CuadDoc], dt: Sequence[DocTokens], qlen: Mapping[int, int], cfg: QACfg, categories: Sequence[str]) -> list[Item]:
    items: list[Item] = []
    for di, doc in enumerate(docs):
        for ci, cat in enumerate(categories):
            W = cfg.max_len - qlen[ci] - 3
            gold = [(g.span.start, g.span.end) for g in doc.gold if g.label == cat]
            tspans = [char_to_tok(dt[di], a, b) for a, b in gold]
            tspans = [t for t in tspans if t is not None]
            for w0 in window_starts(len(dt[di].ids), W, cfg.step):
                w1 = min(w0 + W, len(dt[di].ids))
                tgt = None
                for (ts, te) in tspans:
                    if ts >= w0 and te < w1 and te - ts < cfg.max_answer_tokens:
                        tgt = (ts - w0, te - w0)
                        break
                items.append(Item(di, ci, w0, tgt))
    return items


def sample_items(items: list[Item], ratio: float | None, seed: int, n_cat: int) -> list[Item]:
    """Keep all positive windows; per category sample negatives from docs that have positives."""
    keep = [it for it in items if it.tgt is not None]
    pos_docs = {(it.cat, it.doc) for it in keep}
    pos_count = {c: sum(1 for it in keep if it.cat == c) for c in range(n_cat)}
    for c in range(n_cat):
        pool = [it for it in items if it.cat == c and it.tgt is None and (c, it.doc) in pos_docs]
        if ratio is None:
            keep.extend(pool)
            continue
        n = min(len(pool), int(round(ratio * pos_count[c])))
        rng = np.random.default_rng((seed * 7919 + c) % (2**32))
        keep.extend(pool[i] for i in rng.choice(len(pool), size=n, replace=False)) if pool and n else None
    return keep


def collate(batch: Sequence[Item], dt, qids, special, with_labels: bool):
    cls, sep, pad = special
    seqs, tts, starts, ends = [], [], [], []
    for it in batch:
        q = qids[it.cat]
        W = 512 - len(q) - 3
        ctx = dt[it.doc].ids[it.w0 : it.w0 + W].tolist()
        ids = [cls] + q + [sep] + ctx + [sep]
        seqs.append(ids)
        tts.append([0] * (len(q) + 2) + [1] * (len(ctx) + 1))
        base = len(q) + 2
        if it.tgt is None:
            starts.append(0)
            ends.append(0)
        else:
            starts.append(base + it.tgt[0])
            ends.append(base + it.tgt[1])
    L = max(len(s) for s in seqs)
    ids_t = torch.full((len(seqs), L), pad, dtype=torch.long)
    tt_t = torch.zeros((len(seqs), L), dtype=torch.long)
    am = torch.zeros((len(seqs), L), dtype=torch.long)
    for i, (s, t) in enumerate(zip(seqs, tts)):
        ids_t[i, : len(s)] = torch.tensor(s)
        tt_t[i, : len(t)] = torch.tensor(t)
        am[i, : len(s)] = 1
    out = {"input_ids": ids_t, "token_type_ids": tt_t, "attention_mask": am}
    if with_labels:
        out["start_positions"] = torch.tensor(starts)
        out["end_positions"] = torch.tensor(ends)
    return out


def _prep(tok, docs, categories, cfg):
    questions = category_questions()
    qids = [tok(questions[c], add_special_tokens=False, truncation=True, max_length=96)["input_ids"] for c in categories]
    qlen = {i: len(q) for i, q in enumerate(qids)}
    dt = [tokenize_doc(tok, d.text) for d in docs]
    special = (tok.cls_token_id, tok.sep_token_id, tok.pad_token_id)
    return qids, qlen, dt, special


def train_qa(cfg: QACfg, train_docs: Sequence[CuadDoc], out_dir: Path, log=print) -> dict:
    lower_priority()
    seeds = seed_everything(cfg.seed)
    out_dir.mkdir(parents=True, exist_ok=True)
    tok = AutoTokenizer.from_pretrained(cfg.checkpoint)
    cats = list(cfg.categories)
    t0 = time.time()
    qids, qlen, dt, special = _prep(tok, train_docs, cats, cfg)
    items = build_items(train_docs, dt, qlen, cfg, cats)
    n_all = len(items)
    items = sample_items(items, cfg.neg_ratio, cfg.seed, len(cats))
    if cfg.max_train_windows and len(items) > cfg.max_train_windows:
        rng = np.random.default_rng(cfg.seed)
        items = [items[i] for i in rng.choice(len(items), cfg.max_train_windows, replace=False)]
    n_pos = sum(it.tgt is not None for it in items)
    log(f"windows: {n_all} total -> {len(items)} kept ({n_pos} positive), prep {time.time()-t0:.0f}s")

    # eager attention: the fused memory-efficient SDPA backward kernel crashed ("unspecified launch
    # failure") on this GPU at 512 tokens with padding masks; eager is slower but reliable
    model = AutoModelForQuestionAnswering.from_pretrained(cfg.checkpoint, attn_implementation="eager").to(DEVICE)
    opt = torch.optim.AdamW(model.parameters(), lr=cfg.lr, weight_decay=0.01)
    steps_per_epoch = math.ceil(len(items) / cfg.batch / cfg.accum)
    total = steps_per_epoch * cfg.epochs
    sched = get_linear_schedule_with_warmup(opt, int(cfg.warmup * total), total)
    g = np.random.default_rng(cfg.seed)
    hist = []
    for ep in range(cfg.epochs):
        model.train()
        perm = g.permutation(len(items))
        tl, nb, te = 0.0, 0, time.time()
        for bi in range(0, len(perm), cfg.batch):
            batch = [items[i] for i in perm[bi : bi + cfg.batch]]
            enc = {k: v.to(DEVICE) for k, v in collate(batch, dt, qids, special, True).items()}
            with torch.autocast(device_type="cuda", dtype=torch.bfloat16, enabled=DEVICE == "cuda"):
                out = model(**enc)
            (out.loss / cfg.accum).backward()
            tl += float(out.loss)
            nb += 1
            if nb % cfg.accum == 0 or bi + cfg.batch >= len(perm):
                torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
                opt.step()
                sched.step()
                opt.zero_grad(set_to_none=True)
            if nb % 200 == 0:
                log(f"  ep {ep+1} step {nb}/{math.ceil(len(perm)/cfg.batch)}  loss {tl/nb:.4f}  {nb*cfg.batch/(time.time()-te):.1f} win/s")
        hist.append({"epoch": ep + 1, "train_loss": tl / max(nb, 1), "t": round(time.time() - t0)})
        log(f"epoch {ep+1} done  loss {tl/max(nb,1):.4f}  ({time.time()-t0:.0f}s)")
    model.save_pretrained(out_dir / "model")
    tok.save_pretrained(out_dir / "model")
    meta = {"cfg": asdict(cfg), "seeds": seeds, "history": hist, "n_windows_all": n_all, "n_windows_kept": len(items),
            "n_positive": n_pos, "train_seconds": round(time.time() - t0, 1)}
    (out_dir / "meta.json").write_text(json.dumps(meta, indent=1), encoding="utf-8")
    del model
    torch.cuda.empty_cache()
    return meta


# ---------------------------------------------------------------------------------------------
# inference
# ---------------------------------------------------------------------------------------------
@dataclass
class QACand:
    category: str
    doc_id: str
    start: int
    end: int
    score: float
    text: str


def _window_candidates(sl: np.ndarray, el: np.ndarray, base: int, n_ctx: int, max_ans: int, topk: int = 20, keep: int = 5):
    """sl/el: logits over the full sequence. -> [(i, j, score)] over context-relative token indices."""
    null = sl[0] + el[0]
    s, e = sl[base : base + n_ctx], el[base : base + n_ctx]
    if n_ctx == 0:
        return []
    si = np.argsort(-s)[:topk]
    ei = np.argsort(-e)[:topk]
    I, J = np.meshgrid(si, ei, indexing="ij")
    valid = (J >= I) & (J - I < max_ans)
    sc = np.where(valid, s[I] + e[J] - null, -np.inf)
    flat = np.argsort(-sc, axis=None)[:keep]
    out = []
    for f in flat:
        a, b = np.unravel_index(f, sc.shape)
        if np.isfinite(sc[a, b]):
            out.append((int(I[a, b]), int(J[a, b]), float(sc[a, b])))
    return out


def _nms(c: list[QACand], keep: int = 5, max_overlap: float = 0.5) -> list[QACand]:
    c = sorted(c, key=lambda x: -x.score)
    out: list[QACand] = []
    for x in c:
        ok = True
        for y in out:
            ov = min(x.end, y.end) - max(x.start, y.start)
            if ov > 0 and ov / max(min(x.end - x.start, y.end - y.start), 1) > max_overlap:
                ok = False
                break
        if ok:
            out.append(x)
        if len(out) >= keep:
            break
    return out


class QASystem:
    name = "legalbert-qa"

    def __init__(self, model_dir: Path, device: str | None = None):
        self.dir = Path(model_dir)
        meta = json.loads((self.dir / "meta.json").read_text(encoding="utf-8"))
        self.meta = meta
        c = meta["cfg"]
        c["categories"] = tuple(c["categories"])
        self.cfg = QACfg(**c)
        self.labels = list(self.cfg.categories)
        self.device = device or DEVICE
        self.tok = AutoTokenizer.from_pretrained(self.dir / "model")
        self.model = AutoModelForQuestionAnswering.from_pretrained(self.dir / "model", attn_implementation="eager").to(self.device).eval()
        self.operating = json.loads((self.dir / "operating.json").read_text()) if (self.dir / "operating.json").exists() else {}
        self.calibration = json.loads((self.dir / "calibration.json").read_text()) if (self.dir / "calibration.json").exists() else {}

    def probability(self, cat: str, score: float) -> float:
        c = self.calibration.get(cat, {"a": 1.0, "b": 0.0})
        return float(1.0 / (1.0 + math.exp(-(c["a"] * score + c["b"]))))

    def predict_document(self, doc_id: str, text: str, units: Sequence, preset: str = "thorough", progress=None):
        """Flagged candidates -> Prediction objects. `span` is the unit holding most of the answer,
        `evidence` is the answer itself (which may extend past that unit - the span IS the model output)."""
        from src.schema import Prediction, Span

        cm = self.candidates([(doc_id, text)], progress=progress)
        starts = [u.start for u in units]
        preds = []
        for (did, cat), cs in cm.items():
            ops = self.operating.get(cat)
            if not ops:
                continue
            for c in cs:
                if c.score < ops[preset]["threshold"]:
                    continue
                best, best_ov = None, 0
                lo = max(0, bisect.bisect_right(starts, c.start) - 3)
                for u in units[lo : lo + 40]:
                    ov = min(u.end, c.end) - max(u.start, c.start)
                    if ov > best_ov:
                        best, best_ov = u, ov
                if best is None:
                    continue
                ev = Span(did, c.start, c.end, text[c.start : c.end])
                ev.check(text)
                tier = "strict" if c.score >= ops["strict"]["threshold"] else "balanced" if c.score >= ops["balanced"]["threshold"] else "thorough"
                preds.append(Prediction(best.span, cat, self.probability(cat, c.score), (ev,), None, self.name, f"{self.name}-{preset}", True, (1,),
                                        {"qa_score": c.score, "tier": tier, "ops": ops}))
        return preds

    @torch.no_grad()
    def candidates(self, docs: Sequence[tuple[str, str]], categories: Sequence[str] | None = None, bs: int = 24, progress=None) -> dict[tuple[str, str], list[QACand]]:
        """docs: [(doc_id, text)] -> {(doc_id, category): top candidates (NMS'd)}"""
        cats = list(categories or self.labels)
        questions = category_questions()
        qids = [self.tok(questions[c], add_special_tokens=False, truncation=True, max_length=96)["input_ids"] for c in cats]
        qlen = {i: len(q) for i, q in enumerate(qids)}
        special = (self.tok.cls_token_id, self.tok.sep_token_id, self.tok.pad_token_id)
        dt = [tokenize_doc(self.tok, t) for _, t in docs]
        items = []
        for di in range(len(docs)):
            for ci in range(len(cats)):
                W = 512 - qlen[ci] - 3
                items.extend(Item(di, ci, w0, None) for w0 in window_starts(len(dt[di].ids), W, self.cfg.step))
        pool: dict[tuple[int, int], list[QACand]] = {}
        order = sorted(range(len(items)), key=lambda i: len(dt[items[i].doc].ids[items[i].w0 : items[i].w0 + 512]) + qlen[items[i].cat])
        for b in range(0, len(order), bs):
            batch = [items[i] for i in order[b : b + bs]]
            enc = {k: v.to(self.device) for k, v in collate(batch, dt, qids, special, False).items()}
            with torch.autocast(device_type="cuda", dtype=torch.bfloat16, enabled=self.device == "cuda"):
                out = self.model(**enc)
            sl, el = out.start_logits.float().cpu().numpy(), out.end_logits.float().cpu().numpy()
            for k, it in enumerate(batch):
                q = qlen[it.cat]
                W = 512 - q - 3
                n_ctx = min(W, len(dt[it.doc].ids) - it.w0)
                for i, j, sc in _window_candidates(sl[k], el[k], q + 2, n_ctx, self.cfg.max_answer_tokens):
                    a = int(dt[it.doc].offs[it.w0 + i][0])
                    z = int(dt[it.doc].offs[it.w0 + j][1])
                    pool.setdefault((it.doc, it.cat), []).append(QACand(cats[it.cat], docs[it.doc][0], a, z, sc, docs[it.doc][1][a:z]))
            if progress:
                progress(min(b + bs, len(order)), len(order))
        return {(docs[di][0], cats[ci]): _nms(v) for (di, ci), v in pool.items()}

"""System B - fine-tuned (Legal-)BERT for Unfair-ToS multi-label classification.

Training follows the plan: BCE with pos_weight = clip(n_neg/n_pos, 50) or focal loss (gamma=2),
lr swept {2e-5,3e-5,5e-5}, batch 16 x accumulation 2, up to 20 epochs with patience 3,
linear warm-up 6% then decay, model selection by best DEV MACRO-F1 (tuned per-label thresholds;
micro saturates). Rationales: Integrated Gradients (50 Gauss-Legendre steps, [PAD] baseline,
word-embedding layer - equivalent to Captum's LayerIntegratedGradients, cross-checked in
tests/test_bert_attr.py) as the primary method and attention rollout as the cheap comparison,
both mapped to characters through the fast tokeniser's offset_mapping.
"""
from __future__ import annotations

import json
import math
import time
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Mapping, Sequence

import numpy as np
import torch
import torch.nn as nn
from sklearn.feature_extraction.text import strip_accents_unicode
from transformers import AutoModelForSequenceClassification, AutoTokenizer, get_linear_schedule_with_warmup

from src.evidence import ground as G
from src.evidence.select import chars_to_word_scores, evidence_variants, words
from src.models.base import make_run_id, thresholds_for
from src.models.calibration import PlattCalibrator, best_f1_threshold, operating_points
from src.schema import Prediction, Span
from src.utils.proc import lower_priority
from src.utils.seed import seed_everything

CHECKPOINTS = {
    "legalbert": "nlpaueb/legal-bert-base-uncased",
    "bert": "bert-base-uncased",
    "legalbert_small": "nlpaueb/legal-bert-small-uncased",
}
DEVICE = "cuda" if torch.cuda.is_available() else ("mps" if torch.backends.mps.is_available() else "cpu")  # mps = the Apple GPU (teammate's Mac)


@dataclass
class TrainCfg:
    arch: str = "legalbert"
    lr: float = 2e-5
    loss: str = "bce_pw"  # bce_pw | focal
    max_len: int = 128
    batch: int = 16
    accum: int = 2
    epochs: int = 20
    patience: int = 3
    warmup: float = 0.06
    weight_decay: float = 0.01
    pos_weight_clip: float = 50.0
    focal_gamma: float = 2.0
    seed: int = 42

    @property
    def checkpoint(self) -> str:
        return CHECKPOINTS[self.arch]


class FocalLoss(nn.Module):
    def __init__(self, gamma: float = 2.0):
        super().__init__()
        self.gamma = gamma

    def forward(self, logits: torch.Tensor, y: torch.Tensor) -> torch.Tensor:
        bce = nn.functional.binary_cross_entropy_with_logits(logits, y, reduction="none")
        p = torch.sigmoid(logits)
        pt = p * y + (1 - p) * (1 - y)
        return ((1 - pt) ** self.gamma * bce).mean()


@torch.no_grad()
def predict_logits(model, tok, texts: Sequence[str], max_len: int, bs: int = 128) -> np.ndarray:
    model.eval()
    order = np.argsort([len(t) for t in texts])
    out = np.zeros((len(texts), model.config.num_labels), dtype=np.float32)
    for i in range(0, len(texts), bs):
        idx = order[i : i + bs]
        enc = tok([texts[k] for k in idx], truncation=True, max_length=max_len, padding=True, return_tensors="pt").to(model.device)
        out[idx] = model(**enc).logits.float().cpu().numpy()
    return out


def _macro_f1_tuned(Y: np.ndarray, P: np.ndarray) -> float:
    f = [best_f1_threshold(Y[:, j], P[:, j])[1] for j in range(Y.shape[1]) if Y[:, j].sum() > 0]
    return float(np.mean(f)) if f else 0.0


def train_utos(
    cfg: TrainCfg,
    train_texts: Sequence[str],
    Y_train: np.ndarray,
    dev_texts: Sequence[str],
    Y_dev: np.ndarray,
    out_dir: Path,
    eval_sets: Mapping[str, Sequence[str]] | None = None,
    log=print,
) -> dict:
    """Train, keep the best-dev-macro-F1 epoch, save model + logits. -> history dict."""
    lower_priority()
    seeds = seed_everything(cfg.seed)
    out_dir.mkdir(parents=True, exist_ok=True)
    tok = AutoTokenizer.from_pretrained(cfg.checkpoint)
    L = Y_train.shape[1]
    model = AutoModelForSequenceClassification.from_pretrained(
        cfg.checkpoint, num_labels=L, problem_type="multi_label_classification", attn_implementation="eager"
    ).to(DEVICE)
    n_pos = Y_train.sum(0).clip(min=1)
    n_neg = len(Y_train) - Y_train.sum(0)
    pos_weight = torch.tensor(np.clip(n_neg / n_pos, 1.0, cfg.pos_weight_clip), dtype=torch.float32, device=DEVICE)
    loss_fn = FocalLoss(cfg.focal_gamma) if cfg.loss == "focal" else nn.BCEWithLogitsLoss(pos_weight=pos_weight)

    nd = ["bias", "LayerNorm.weight"]
    params = [
        {"params": [p for n, p in model.named_parameters() if not any(x in n for x in nd)], "weight_decay": cfg.weight_decay},
        {"params": [p for n, p in model.named_parameters() if any(x in n for x in nd)], "weight_decay": 0.0},
    ]
    opt = torch.optim.AdamW(params, lr=cfg.lr)
    steps_per_epoch = math.ceil(len(train_texts) / cfg.batch / cfg.accum)
    total = steps_per_epoch * cfg.epochs
    sched = get_linear_schedule_with_warmup(opt, int(cfg.warmup * total), total)
    g = torch.Generator().manual_seed(cfg.seed)

    Yt = torch.tensor(Y_train, dtype=torch.float32)
    best = {"f1": -1.0, "epoch": -1, "state": None}
    hist = []
    bad = 0
    t0 = time.time()
    for ep in range(cfg.epochs):
        model.train()
        perm = torch.randperm(len(train_texts), generator=g).tolist()
        tl, nb = 0.0, 0
        for bi in range(0, len(perm), cfg.batch):
            idx = perm[bi : bi + cfg.batch]
            enc = tok([train_texts[k] for k in idx], truncation=True, max_length=cfg.max_len, padding=True, return_tensors="pt").to(DEVICE)
            with torch.autocast(device_type="cuda", dtype=torch.bfloat16, enabled=DEVICE == "cuda"):
                logits = model(**enc).logits
            loss = loss_fn(logits.float(), Yt[idx].to(DEVICE)) / cfg.accum
            loss.backward()
            tl += float(loss) * cfg.accum
            nb += 1
            if nb % cfg.accum == 0 or bi + cfg.batch >= len(perm):
                torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
                opt.step()
                sched.step()
                opt.zero_grad(set_to_none=True)
        dev_logits = predict_logits(model, tok, dev_texts, cfg.max_len)
        P = 1 / (1 + np.exp(-dev_logits))
        f1 = _macro_f1_tuned(Y_dev, P)
        f1_05 = float(np.mean([(2 * ((P[:, j] >= .5) & (Y_dev[:, j] == 1)).sum()) / max(((P[:, j] >= .5).sum() + Y_dev[:, j].sum()), 1) for j in range(L) if Y_dev[:, j].sum() > 0]))
        hist.append({"epoch": ep + 1, "train_loss": tl / max(nb, 1), "dev_macro_f1_tuned": f1, "dev_macro_f1_0.5": f1_05, "t": round(time.time() - t0)})
        log(f"  ep {ep+1:2d}  loss {tl/max(nb,1):.4f}  dev macro-F1 tuned {f1:.4f} | @0.5 {f1_05:.4f}  ({time.time()-t0:.0f}s)")
        if f1 > best["f1"] + 1e-5:
            best.update(f1=f1, epoch=ep + 1, state={k: v.detach().cpu().clone() for k, v in model.state_dict().items()})
            bad = 0
        else:
            bad += 1
            if bad >= cfg.patience:
                log(f"  early stop (patience {cfg.patience})")
                break
    model.load_state_dict(best["state"])
    model.save_pretrained(out_dir / "model")
    tok.save_pretrained(out_dir / "model")
    dev_logits = predict_logits(model, tok, dev_texts, cfg.max_len)
    np.save(out_dir / "dev_logits.npy", dev_logits)
    for name, texts in (eval_sets or {}).items():
        np.save(out_dir / f"{name}_logits.npy", predict_logits(model, tok, texts, cfg.max_len))
    # calibration + operating points are fitted on DEV only
    cals = [PlattCalibrator().fit(dev_logits[:, j], Y_dev[:, j]) for j in range(L)]
    meta = {
        "cfg": asdict(cfg), "seeds": seeds, "best_epoch": best["epoch"], "best_dev_macro_f1": best["f1"],
        "history": hist, "calibrators": [{"a": c.a, "b": c.b, "fitted": c.fitted} for c in cals],
        "train_seconds": round(time.time() - t0, 1),
        "model_version": getattr(model.config, "_commit_hash", None),
    }
    (out_dir / "meta.json").write_text(json.dumps(meta, indent=1), encoding="utf-8")
    del model
    torch.cuda.empty_cache()
    return meta


# ---------------------------------------------------------------------------------------------
# inference + rationales
# ---------------------------------------------------------------------------------------------
def integrated_gradients(model, input_ids, attention_mask, baseline_ids, target: int, steps: int = 50) -> torch.Tensor:
    """IG of logit[target] w.r.t. the word embeddings, Gauss-Legendre quadrature. -> (T,) attributions."""
    emb = model.get_input_embeddings()
    x = emb(input_ids).detach()
    b = emb(baseline_ids).detach()
    nodes, weights = np.polynomial.legendre.leggauss(steps)
    alphas = torch.tensor((nodes + 1) / 2, dtype=x.dtype, device=x.device)
    w = torch.tensor(weights / 2, dtype=x.dtype, device=x.device)
    interp = (b + alphas[:, None, None] * (x - b)).requires_grad_(True)
    out = model(inputs_embeds=interp, attention_mask=attention_mask.expand(steps, -1)).logits[:, target].sum()
    grads = torch.autograd.grad(out, interp)[0]
    avg = (grads * w[:, None, None]).sum(0)
    return ((x - b)[0] * avg).sum(-1)


def attention_rollout(attentions: Sequence[torch.Tensor]) -> torch.Tensor:
    """Abnar & Zuidema rollout, CLS row. attentions: per layer (1, heads, T, T)."""
    T = attentions[0].shape[-1]
    I = torch.eye(T, device=attentions[0].device)
    roll = I
    for A in attentions:
        a = A[0].mean(0) + I
        a = a / a.sum(-1, keepdim=True)
        roll = a @ roll
    return roll[0]


def moving_average(x: np.ndarray, k: int = 3) -> np.ndarray:
    if len(x) == 0 or k <= 1:
        return x
    pad = k // 2
    xp = np.pad(x, (pad, pad), mode="edge")
    return np.convolve(xp, np.ones(k) / k, mode="valid")


class BertSystem:
    name = "legalbert"

    def __init__(self, model_dir: Path, name: str | None = None, device: str | None = None):
        model_dir = Path(model_dir)
        self.dir = model_dir
        meta = json.loads((model_dir / "meta.json").read_text(encoding="utf-8"))
        self.meta = meta
        self.cfg = TrainCfg(**meta["cfg"])
        self.name = name or self.cfg.arch
        self.device = device or DEVICE
        self.tok = AutoTokenizer.from_pretrained(model_dir / "model")
        self.model = AutoModelForSequenceClassification.from_pretrained(model_dir / "model", attn_implementation="eager").to(self.device).eval()
        for p in self.model.parameters():
            p.requires_grad_(False)
        from src.data.labels import UTOS_LABELS

        self.labels = list(UTOS_LABELS)
        self.calibrators = [PlattCalibrator(**c) for c in meta["calibrators"]]
        self.operating = json.loads((model_dir / "operating.json").read_text()) if (model_dir / "operating.json").exists() else {}
        self.max_len = self.cfg.max_len
        self.offset_failures = 0

    def set_operating(self, Y_dev: np.ndarray) -> None:
        logits = np.load(self.dir / "dev_logits.npy")
        P = self.proba_from_logits(logits)
        self.operating = {l: operating_points(Y_dev[:, j], P[:, j]) for j, l in enumerate(self.labels)}
        (self.dir / "operating.json").write_text(json.dumps(self.operating, indent=1))

    # ---------------------------------------------------------------- scoring
    def logits(self, texts: Sequence[str]) -> np.ndarray:
        return predict_logits(self.model, self.tok, list(texts), self.max_len)

    def proba_from_logits(self, S: np.ndarray) -> np.ndarray:
        return np.stack([self.calibrators[j](S[:, j]) for j in range(len(self.labels))], axis=1)

    def proba(self, texts: Sequence[str]) -> np.ndarray:
        return self.proba_from_logits(self.logits(texts))

    def score(self, units: Sequence[Span]) -> np.ndarray:
        return self.proba([u.text for u in units])

    def threshold_vector(self, preset: str = "balanced") -> np.ndarray:
        return thresholds_for(self.operating, self.labels, preset)

    # ---------------------------------------------------------------- attributions
    def _encode(self, text: str):
        enc = self.tok(text, truncation=True, max_length=self.max_len, return_offsets_mapping=True, return_tensors="pt")
        offsets = enc.pop("offset_mapping")[0].tolist()
        return enc.to(self.device), offsets

    def _tokens_to_chars(self, text: str, tok_scores: np.ndarray, offsets: list[tuple[int, int]]) -> np.ndarray:
        """Spread wordpiece attributions over characters via offset_mapping (round trip checked)."""
        cs = np.zeros(len(text))
        toks = self.tok.convert_ids_to_tokens(self._last_ids)
        for t, (s, e), v in zip(toks, offsets, tok_scores):
            if e <= s:  # special tokens
                continue
            assert 0 <= s < e <= len(text)
            piece = t[2:] if t.startswith("##") else t
            if piece != "[UNK]" and strip_accents_unicode(text[s:e].lower()).replace(" ", "") != piece:
                self.offset_failures += 1
            cs[s:e] += v
        return cs

    def char_attribution(self, text: str, j: int, method: str = "ig", steps: int = 50) -> np.ndarray:
        enc, offsets = self._encode(text)
        ids = enc["input_ids"]
        self._last_ids = ids[0].tolist()
        special = np.array([e <= s for s, e in offsets])
        if method == "ig":
            base = torch.full_like(ids, self.tok.pad_token_id)
            base[0, 0], base[0, -1] = ids[0, 0], ids[0, -1]  # keep [CLS]/[SEP]
            with torch.enable_grad():
                attr = integrated_gradients(self.model, ids, enc["attention_mask"], base, j, steps).detach().cpu().numpy()
            attr = np.clip(attr, 0, None)
        elif method == "rollout":
            with torch.no_grad():
                out = self.model(**enc, output_attentions=True)
            attr = attention_rollout(out.attentions).cpu().numpy()
        else:
            raise ValueError(method)
        attr = attr.copy()
        attr[special] = 0.0
        keep = ~special
        attr[keep] = moving_average(attr[keep], 3)  # 3-token smoothing (plan)
        return self._tokens_to_chars(text, attr, offsets)

    def evidence_for(self, text: str, j: int, method: str = "ig") -> dict:
        cs = self.char_attribution(text, j, method)
        ws = words(text)
        return evidence_variants(text, chars_to_word_scores(cs, ws), wspans=ws)

    # ---------------------------------------------------------------- predict
    def predict(
        self,
        units: Sequence[Span],
        raw_docs: Mapping[str, str] | None = None,
        *,
        preset: str = "balanced",
        with_evidence: bool = True,
        run_id: str | None = None,
        ledger: G.GroundingLedger | None = None,
        method: str = "ig",
        dense: bool = False,
        only_labels: set[str] | None = None,
    ) -> list[Prediction]:
        run_id = run_id or make_run_id(self.name, preset, self.cfg.seed)
        P = self.score(units)
        thr = self.threshold_vector(preset)
        out: list[Prediction] = []
        for i, u in enumerate(units):
            for j, lab in enumerate(self.labels):
                if only_labels is not None and lab not in only_labels:
                    continue
                flagged = bool(P[i, j] >= thr[j])
                if not (flagged or dense):
                    continue
                ev: tuple[Span, ...] = ()
                extras: dict = {}
                tiers: tuple[int, ...] = ()
                if flagged and with_evidence:
                    v = self.evidence_for(u.text, j, method)
                    doc = raw_docs[u.doc_id] if raw_docs else None

                    def mk(rs: int, re_: int) -> Span:
                        a, b = u.start + rs, u.start + re_
                        return G.direct(doc, u.doc_id, a, b, ledger, self.name) if doc is not None else Span(u.doc_id, a, b, u.text[rs:re_])

                    ev = tuple(mk(a, b) for a, b in v["adaptive"])
                    tiers = (1,) * len(ev)
                    extras["evidence_budgets"] = {k: [mk(a, b) for a, b in spans] for k, spans in v["budgets"].items()}
                out.append(Prediction(u, lab, float(P[i, j]), ev, None, self.name, run_id, flagged, tiers, extras))
        return out

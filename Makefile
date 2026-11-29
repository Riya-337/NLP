# Reproduce tables and figures from data/raw.      make all     (light by default; heavy GPU jobs are separate targets)
# On Windows without make, run the python commands below directly (see README "Reproduce").
PY ?= python

.PHONY: all setup data test light faith heavy-quick heavy-full llm-small study-preds aggregate frontend serve mt mt-eval study-pool indian-eval

all: data test light faith aggregate

setup:
	$(PY) -m pip install -r requirements.txt

data:                       ## download raw data (immutable afterwards), pin splits
	$(PY) -m src.data.download

test:
	$(PY) -m pytest tests -q

light:                      ## CPU only, minutes
	$(PY) -m src.experiments.tfidf_utos
	$(PY) -m src.experiments.tfidf_cuad
	$(PY) -m src.experiments.transfer
	$(PY) -m src.experiments.refresh_operating

faith:                      ## ~5 min on the GPU: comprehensiveness / sufficiency at matched budgets, explanation pre-screens
	$(PY) -m src.experiments.faith_utos

heavy-quick:                ## condensed training for modest hardware (tens of minutes)
	$(PY) -m src.experiments.bert_utos --final --quick --seeds 3
	$(PY) -m src.experiments.bert_cuad --condensed

heavy-full:                 ## the full schedule from the plan (hours of GPU)
	$(PY) -m src.experiments.bert_utos --sweep
	$(PY) -m src.experiments.bert_utos --final
	$(PY) -m src.experiments.bert_cuad --neg-ratio 5 --epochs 2

llm-small:                  ## ANTHROPIC_API_KEY, else the local model (scripts/download_llm.py first); small subset
	$(PY) -m src.experiments.llm_utos --condition C1 --n 200
	$(PY) -m src.experiments.llm_utos --condition C2 --n 200

study-preds:                ## flagged CUAD predictions for the blinded human-study sampler
	$(PY) -m src.experiments.collect_cuad_preds --systems tfidf

aggregate:                  ## -> reports/tables/summary.json (what the Results page reads)
	$(PY) -m src.experiments.aggregate

frontend:                   ## install the app's dependencies (needs bun)
	cd frontend && bun install

serve:                      ## the API on http://127.0.0.1:8000; then, in a second terminal: cd frontend && bun run dev  ->  http://127.0.0.1:8080
	$(PY) -m src.serve.app

mt:                         ## optional: the ~306 MB offline Hindi translation model (stored outside the repo)
	$(PY) scripts/download_mt.py hi

mt-eval:                    ## CPU, ~4 min: chrF vs hand-written Hindi, with/without protection, fp32 vs int8, memory
	$(PY) -m src.experiments.mt_eval

study-pool:                 ## CPU: candidates for the ~60-item faithfulness study (Unfair-ToS test + your Indian sample)
	$(PY) -m src.experiments.collect_utos_preds

indian-eval:                ## after you annotate ~12 Indian documents: public-split vs Indian-text macro-F1
	$(PY) -m src.experiments.fresh_eval

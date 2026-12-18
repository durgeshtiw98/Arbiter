# Arbiter

A synthetic payment dispute demo. An OpenAI-powered coordinator works with an investigator, policy reviewer, and writer. The investigator and reviewer have separate read-only tools, and the writer produces a local draft after verdict validation. It does not move money or send messages. Do not use real customer data.

## Run locally

Use Python 3.11+ and Node.js. Install the backend dependencies and set your OpenAI API key in the terminal (never commit the key):

```sh
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
# Add OPENAI_API_KEY to the local .env file first
uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

In another terminal:

```sh
npm install
npm run dev
```

Open http://127.0.0.1:3000/#demo. API usage may incur charges. Without a key the demo reports that the agent is not configured. `OPENAI_MODEL` can be changed to an accessible model supporting Responses API function calling.

The first request seeds local synthetic SQLite data and a small historical-case set. `data/`, `drafts/`, and `logs/` are local runtime data; drafts are never sent. The current similar-case search is keyword based, and the policy set is a small prototype. Evaluation metrics have not been measured. The interface is a portfolio prototype, not a financial decision system.

## Generate the synthetic dataset

Run the generator from the project root (it replaces the four generated outputs):

```sh
python3 seed.py
# Example with custom sizes and seed:
python3 seed.py --transactions 1000 --customers 300 --past-cases 500 --eval-cases 50 --seed 42
```

Python 3.11 and the standard library are sufficient. The optional tests use `pytest` (`python3 -m pytest tests/test_seed.py`). The generator uses a fixed reference date of **2026-12-01** and a fixed random seed by default, so identical arguments generate identical files, including the SQLite database. It prints dataset counts and the decision distributions. Customer `past_disputes` represents the preceding twelve months.

- `data/disputes.db` contains synthetic customers and transactions; `refund_rate` is derived from each customer's history.
- `data/policies.json` contains the seven example rules and their limits.
- `data/past_cases.json` contains labeled synthetic historical cases, including the transaction and customer snapshots used to produce each label.
- `evals/cases.json` contains separate evaluation disputes, expected decisions, group labels, and boundary-scenario names. Evaluation transactions are reserved and never reused in historical cases. The default mix is 15 clear refunds, 10 clear rejections, 10 escalations, and 15 boundary cases. For other counts the proportions are scaled with largest-remainder rounding.

All labels come from `decide()` in `seed.py`: missing or conflicting data, amount limit, repeat history, expired window, confirmed delivery, then refund, in that order. A claim that conflicts with confirmed delivery is not by itself treated as conflicting *stored* evidence. A missing-customer evaluation case has a null customer ID and is labeled for escalation. The input must allow at least one transaction per evaluation case plus one additional transaction if past cases are requested, and at least four customers if evaluation cases are requested; invalid sizes are rejected before output is changed.

This data and its labels are generated examples, not an independently reviewed evaluation or a measured pass rate. Re-running the generator replaces `data/disputes.db`, `data/policies.json`, `data/past_cases.json`, and `evals/cases.json`. Avoid running it while requests or evaluations are in progress.

## Deploying the website on Vercel

Import this repository as a Next.js project and leave the Output Directory override disabled. The repository's `vercel.json` selects the Next.js framework preset and its default build output. If the project previously specified `public` as the output directory, remove that override in Vercel project settings and redeploy.

This deploys the frontend only. The FastAPI agent currently runs separately on localhost and is not deployed by this configuration. To use the interactive demo from a hosted site, deploy and secure the backend separately, configure its allowed frontend origin, and set `NEXT_PUBLIC_API_URL` to its HTTPS address in Vercel before rebuilding. Never expose `OPENAI_API_KEY` as a `NEXT_PUBLIC_` variable.

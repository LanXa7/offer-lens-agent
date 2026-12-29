# Agent advisor

The authenticated POST /advisor/ask endpoint runs a fresh pi Agent session for each question. It loads the current account's encrypted DeepSeek configuration, then provides account-scoped profile lookup plus read-only historical statistics, case search, school resolution, and admission scoring tools.

Set the normal server environment in .env.dev, apply the existing database migrations, configure a DeepSeek model and API key through /model-config, and start the server. From the repository root, the local CLI accepts the account ID and a question:

    bun run --cwd apps/server agent:ask -- 123456789 "Compare MS computer science admissions at Example University"

The CLI prints one JSON line per tool event and a final JSON answer. Tool-start arguments redact score and credential fields. Tool results report bounded summaries and source names. Provider failures and model credentials are not printed. The case-search tool returns at most five structured records, and it does not return free-text background.

Install the Python model environment from the repository root with `uv sync --locked`, then start the local scorer separately with `bun run --cwd apps/server model:serve`. When the scorer is unavailable, its tool returns a historical-statistics fallback. Advisor requests have a 40-second default timeout, after which the caller can retry.

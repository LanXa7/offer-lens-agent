FROM oven/bun:latest

WORKDIR /workspace

COPY package.json bun.lock ./
COPY apps ./apps
COPY data/derived/manifest.json ./data/derived/manifest.json
COPY data/derived/historical-applications.jsonl ./data/derived/historical-applications.jsonl

RUN bun install --frozen-lockfile

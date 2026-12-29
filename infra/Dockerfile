FROM oven/bun:1.4.5

WORKDIR /workspace

COPY package.json bun.lock ./
COPY apps ./apps
COPY packages ./packages

RUN bun install --frozen-lockfile

FROM oven/bun:1.4.5

WORKDIR /workspace

COPY package.json bun.lock ./
COPY apps ./apps

RUN bun install --frozen-lockfile

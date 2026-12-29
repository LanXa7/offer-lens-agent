FROM oven/bun:latest

WORKDIR /workspace

COPY package.json bun.lock ./
COPY apps ./apps

RUN bun install --frozen-lockfile

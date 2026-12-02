# ---------- build stage ----------
FROM node:24-bookworm-slim AS build
WORKDIR /app

# Prisma needs openssl, which the slim image doesn't include
RUN apt-get update -y && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*

COPY package*.json ./
RUN npm ci

COPY tsconfig.json ./

COPY prisma ./prisma
COPY prisma.config.ts ./
# generate only reads the schema; the URL is a placeholder because prisma.config.ts requires one
RUN DATABASE_URL="postgresql://user:pass@localhost:5432/db" npx prisma generate

COPY src ./src
RUN npm run build

# tsc does not copy the native Prisma engine file, so put it next to the compiled client
RUN cp src/generated/*.node dist/generated/

# ---------- runtime stage ----------
FROM node:24-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production

RUN apt-get update -y && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*

# prisma is in your "dependencies", so the CLI is available for `migrate deploy`
COPY package*.json ./
RUN npm ci --omit=dev

COPY --from=build /app/dist ./dist
COPY prisma ./prisma
COPY prisma.config.ts ./

USER node
EXPOSE 3000

# exec form, so SIGTERM reaches Node and your graceful shutdown runs
CMD ["node", "dist/index.js"]

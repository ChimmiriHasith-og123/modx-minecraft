# Multi-stage Dockerfile for self-hosting MODX
FROM node:22-alpine AS builder
WORKDIR /app
COPY package.json bun.lock* package-lock.json* ./
RUN npm install --no-audit --no-fund
COPY . .
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
COPY package.json bun.lock* package-lock.json* ./
RUN npm install --no-audit --no-fund
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/server.ts ./server.ts
COPY --from=builder /app/packages ./packages
COPY --from=builder /app/public ./public
EXPOSE 3000
CMD ["npx", "tsx", "server.ts"]

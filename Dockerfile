# Origins: one container serves the built site and the API from a single Node process.
# Every COPY names its paths, so local secrets (server/.env.local), caches (server/data/) and host
# node_modules never enter an image. The CoinGecko key arrives at runtime as COINGECKO_API_KEY.

# ---- Stage 1: build the web app ----
FROM node:22-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json ./
COPY server/package.json server/
COPY web/package.json web/
RUN npm ci
COPY shared/ shared/
COPY web/index.html web/vite.config.ts web/tsconfig.json web/
COPY web/src/ web/src/
RUN npm run build -w web

# ---- Stage 2: runtime ----
FROM node:22-alpine AS runtime
ENV HOST=0.0.0.0 PORT=8792 NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
COPY server/package.json server/
COPY web/package.json web/
# Production deps for the server only, plus tsx (the server runs its TypeScript directly), pinned to the lockfile.
RUN npm ci --omit=dev -w server \
 && npm install --no-save -w server "tsx@$(node -p "require('./package-lock.json').packages['node_modules/tsx'].version")" \
 && npm cache clean --force
COPY shared/ shared/
COPY server/src/ server/src/
COPY --from=builder /app/web/dist/ web/dist/
# server/data holds the disk cache and the weekly snapshots; mount a persistent volume here.
RUN mkdir -p /app/server/data && chown -R node:node /app/server/data
USER node
EXPOSE 8792
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT}/api/health" >/dev/null || exit 1
CMD ["npm", "start", "-w", "server"]

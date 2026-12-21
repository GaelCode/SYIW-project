# étape 1 : build
FROM node:22-alpine AS build
WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY tsconfig.json ./
COPY prisma.config.ts ./
COPY prisma ./prisma
COPY src ./src

# URL factice uniquement pour charger prisma.config.ts.
# prisma generate ne contacte pas PostgreSQL.
RUN DATABASE_URL="postgresql://build:build@127.0.0.1:5432/build" npx prisma generate

RUN npm run build

# étape 2 : runtime
FROM node:22-alpine
ENV NODE_ENV=production
ENV PORT=3001
WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY --from=build /app/dist ./dist

USER node
EXPOSE 3001

HEALTHCHECK --interval=5s --timeout=3s --retries=10 \
  CMD wget -q -O /dev/null http://127.0.0.1:${PORT}/health || exit 1

CMD ["node", "dist/server.js"]
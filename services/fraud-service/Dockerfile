# étape 1 : build
FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

# étape 2 : runtime
FROM node:20-alpine
ENV NODE_ENV=production
ENV PORT=50051
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY --from=build /app/dist ./dist
COPY fraud.proto ./fraud.proto
USER node
USER node
EXPOSE 50051
CMD ["node", "dist/server.js"]

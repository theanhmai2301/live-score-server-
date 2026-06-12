# live-score-server — production image
# Multi-stage: build TypeScript → run only the compiled JS with prod deps.

# ---- build stage ----
FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
RUN npm run build

# ---- runtime stage ----
FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm install --omit=dev
COPY --from=build /app/dist ./dist
# Cloud platforms inject PORT; the server reads it (config.ts). 3000 is the local default.
EXPOSE 3000
CMD ["node", "dist/src/index.js"]

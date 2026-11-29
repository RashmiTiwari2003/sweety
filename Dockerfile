FROM node:22-bookworm-slim AS build

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY client ./client
ARG APP_TIME_ZONE=Asia/Kolkata
RUN VITE_API_URL=/api npm run build:client

FROM node:22-bookworm-slim

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY server ./server
COPY --from=build /app/client/dist ./client/dist

ENV SERVE_CLIENT=true
USER node
EXPOSE 5000
CMD ["sh", "-c", "npm run db:setup && exec node server/src/index.js"]

FROM node:22-bookworm-slim AS client-build

WORKDIR /app/client
COPY client/package*.json ./
RUN npm ci
COPY client/ ./
RUN npm run build

FROM node:22-bookworm-slim AS runtime

WORKDIR /app
COPY server/package*.json ./server/
RUN npm ci --prefix server --omit=dev \
    && mkdir -p /data \
    && chown -R node:node /data /app/server
COPY --chown=node:node server/src ./server/src
COPY --from=client-build --chown=node:node /app/client/dist ./client/dist

ENV NODE_ENV=production
ENV PORT=4000
ENV DB_PATH=/data/expenses.db

VOLUME ["/data"]
EXPOSE 4000
USER node

CMD ["node", "server/src/index.js"]

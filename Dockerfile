FROM node:22-trixie-slim AS runtime

ENV NODE_ENV=production
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY server.js ./
COPY config ./config
COPY public ./public
COPY scripts/backup.js scripts/restore.js ./scripts/

RUN mkdir -p /app/data /app/backups && chown node:node /app/data /app/backups
USER node

FROM runtime AS test
ENV NODE_ENV=test
COPY test ./test
RUN --network=none npm test

FROM runtime AS production
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/health').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"

CMD ["node", "server.js"]

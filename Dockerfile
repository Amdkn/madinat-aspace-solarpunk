# Madinat, self-hosted: the built city + its gateway in one small image (no orchestrator inside: Cubefarm and/or
# Agent Office run beside it, on the same machine or over a tailnet). See docs/DEPLOY.md.
FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production \
    MADINAT_HOST=0.0.0.0 \
    MADINAT_PORT=4480 \
    MADINAT_HOME=/data
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY gateway ./gateway
# The gateway folds orchestrator frames with the same pure mappers as the browser (type-stripped at runtime).
COPY src/orchestrator ./src/orchestrator
# The volume must belong to the runtime user, or the first write (session key) fails with EACCES.
RUN mkdir -p /data && chown node:node /data
VOLUME ["/data"]
EXPOSE 4480
USER node
HEALTHCHECK --interval=30s --timeout=4s CMD node -e "fetch('http://127.0.0.1:'+process.env.MADINAT_PORT+'/api/config').then(r=>process.exit(r.status<500?0:1)).catch(()=>process.exit(1))"
CMD ["node", "--experimental-strip-types", "--no-warnings", "gateway/server.mjs"]

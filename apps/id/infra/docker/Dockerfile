FROM node:24.16.0-bookworm-slim AS build
WORKDIR /workspace
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/brand packages/brand
COPY packages/transactional-email packages/transactional-email
COPY apps/id apps/id
RUN npm ci --workspace @branespace/id --workspace @branespace/transactional-email --include-workspace-root=false --ignore-scripts --no-audit --no-fund && npm run build --workspace @branespace/id

FROM node:24.16.0-bookworm-slim
WORKDIR /workspace
ENV NODE_ENV=production ID_LISTEN_HOST=0.0.0.0 PORT=5182 ID_ASSETS_ROOT=/workspace/apps/id/dist/assets
COPY package.json package-lock.json ./
COPY packages/brand/package.json packages/brand/package.json
COPY packages/transactional-email packages/transactional-email
COPY apps/id/package.json apps/id/package.json
RUN npm ci --workspace @branespace/id --workspace @branespace/transactional-email --include-workspace-root=false --omit=dev --ignore-scripts --no-audit --no-fund && npm cache clean --force
COPY --from=build --chown=node:node /workspace/apps/id/dist /workspace/apps/id/dist
COPY --from=build --chown=node:node /workspace/apps/id/migrations /workspace/apps/id/migrations
USER node
EXPOSE 5182
CMD ["node", "apps/id/dist/node/server.mjs"]

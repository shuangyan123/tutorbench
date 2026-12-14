FROM node:24.24.0-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8 AS base

# 固定镜像中的这五组系统库落后于 Bookworm 安全仓库。基础镜像刷新后复核差异。
RUN apt-get update -o APT::Update::Error-Mode=any \
    && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends --only-upgrade \
        libc6 libc-bin \
        zlib1g libzstd1 \
        libpam0g libpam-modules libpam-modules-bin libpam-runtime \
        bsdutils libblkid1 libmount1 libsmartcols1 libuuid1 mount util-linux util-linux-extra \
    && rm -rf /var/lib/apt/lists/*

FROM base AS build

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY services/community-review-service/package.json services/community-review-service/package-lock.json services/community-review-service/
RUN npm ci --prefix services/community-review-service --ignore-scripts
COPY tsconfig.json ./
COPY src ./src
COPY scripts/community-review-portal-build.mjs ./scripts/community-review-portal-build.mjs
COPY services/community-review-service ./services/community-review-service
RUN npm run build
RUN npm run community-review:build
RUN npm run community-review:portal:build
RUN npm prune --prefix services/community-review-service --omit=dev --ignore-scripts --offline --no-audit --no-fund

FROM base

ENV COMMUNITY_REVIEW_ENV=production
ENV COMMUNITY_REVIEW_HOST=0.0.0.0
ENV COMMUNITY_REVIEW_PORT=8787
ENV COMMUNITY_REVIEW_MATERIAL_ROOT=/app/private-material
WORKDIR /app
COPY --from=build /app/services/community-review-service/dist services/community-review-service/dist
COPY --from=build /app/services/community-review-service/migrations services/community-review-service/migrations
COPY --from=build /app/services/community-review-service/node_modules services/community-review-service/node_modules
RUN mkdir -p /app/private-material && chown -R node:node /app
USER node

EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 CMD node --input-type=module -e "const r=await fetch('http://127.0.0.1:8787/health/live'); if(!r.ok) process.exit(1)"
CMD ["node", "services/community-review-service/dist/services/community-review-service/src/cli.js", "serve"]

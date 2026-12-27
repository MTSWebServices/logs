FROM node:26-alpine AS base

WORKDIR /app

COPY package*.json ./

FROM base AS build
RUN --mount=type=cache,target=/root/.npm npm ci

COPY tsconfig*.json nest-cli.json vitest.config*.ts ./
COPY ./src ./src
COPY ./test ./test

RUN npm exec -- tsc --noEmit --incremental false
RUN npm run test
RUN npm run test:e2e
RUN npm run build


FROM base AS production

ENV NODE_ENV=production
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev

ARG VERSION=dev
ARG REVISION=unknown
LABEL org.opencontainers.image.source="https://github.com/MobileTeleSystems/logs" \
      org.opencontainers.image.licenses="MIT" \
      org.opencontainers.image.version="${VERSION}" \
      org.opencontainers.image.revision="${REVISION}"

COPY --from=build /app/dist ./dist

USER node
EXPOSE 3000
CMD ["node", "dist/main.js"]

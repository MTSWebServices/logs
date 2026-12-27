FROM node:26-alpine AS build

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY tsconfig*.json nest-cli.json vitest.config*.ts ./
COPY ./src ./src
COPY ./test ./test

RUN npm exec -- tsc --noEmit --incremental false
RUN npm run test
RUN npm run test:e2e
RUN npm run build


FROM node:26-alpine AS production

ARG NODE_ENV=production
ENV NODE_ENV=${NODE_ENV}

WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev

COPY --from=build /app/dist ./dist

CMD ["node", "dist/main.js"]

FROM node:22.16-alpine AS build
WORKDIR /work
COPY package*.json ./
RUN npm ci --no-audit --no-fund
COPY src ./src
COPY eval ./eval
COPY scripts/export.js ./scripts/
COPY index.html ./
RUN npm run demo

FROM nginx:1.27-alpine
COPY --from=build /work/index.html /usr/share/nginx/html/
COPY --from=build /work/demo/ /usr/share/nginx/html/demo/
COPY docs/ /usr/share/nginx/html/docs/
HEALTHCHECK --interval=15s --timeout=4s --retries=4 CMD wget -q -O /dev/null http://127.0.0.1/ && wget -q -O /dev/null http://127.0.0.1/demo/JobAtlas.html

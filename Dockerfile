# syntax=docker/dockerfile:1

FROM node:22-alpine AS build
WORKDIR /build
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM nginx:alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /build/dist/kassa-fe/browser /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=20s --timeout=4s --start-period=10s --retries=5 \
    CMD wget -qO- http://127.0.0.1/index.html > /dev/null || exit 1

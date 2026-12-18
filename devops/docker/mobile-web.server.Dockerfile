# syntax=docker/dockerfile:1.7
# =============================================================================
# MEKONG AUTO 3S - MOBILE WEB (iOS SAFARI / PWA) SERVER DOCKERFILE (SV10 DEVOPS)
# Builds Expo Web static SPA from mobile-app/ with iOS Add-to-Home-Screen
# metadata (apple-touch-icon + standalone manifest) without modifying mobile-app/.
# Build context: ../../mobile-app
# =============================================================================
FROM node:22-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN --mount=type=cache,id=npm-cache,target=/root/.npm,sharing=locked \
    npm ci --fetch-retries=5 --fetch-retry-mintimeout=2000 --fetch-retry-maxtimeout=15000

COPY . .

ARG EXPO_PUBLIC_USE_MOCK_API=false
ARG EXPO_PUBLIC_USE_MOCK_SOCKET=false
ARG EXPO_PUBLIC_USE_WORKSHOP_INTAKE_API=true
ARG EXPO_PUBLIC_USE_WORKSHOP_TECH_API=true
ARG EXPO_PUBLIC_API_BASE_URL=https://app.mekongauto3s.id.vn/api/v1
ARG EXPO_PUBLIC_WORKSHOP_SERVICE_URL=https://app.mekongauto3s.id.vn/api/v1
ARG EXPO_PUBLIC_WS_URL=wss://app.mekongauto3s.id.vn/ws/service-progress
ARG EXPO_PUBLIC_WORKSHOP_ADVISOR_ID=11111111-1111-4111-8111-111111111106
ARG EXPO_PUBLIC_WORKSHOP_FOREMAN_ID=11111111-1111-4111-8111-111111111107
ARG EXPO_PUBLIC_WORKSHOP_TECHNICIAN_ID=11111111-1111-4111-8111-111111111108

ENV EXPO_PUBLIC_USE_MOCK_API=${EXPO_PUBLIC_USE_MOCK_API} \
    EXPO_PUBLIC_USE_MOCK_SOCKET=${EXPO_PUBLIC_USE_MOCK_SOCKET} \
    EXPO_PUBLIC_USE_WORKSHOP_INTAKE_API=${EXPO_PUBLIC_USE_WORKSHOP_INTAKE_API} \
    EXPO_PUBLIC_USE_WORKSHOP_TECH_API=${EXPO_PUBLIC_USE_WORKSHOP_TECH_API} \
    EXPO_PUBLIC_API_BASE_URL=${EXPO_PUBLIC_API_BASE_URL} \
    EXPO_PUBLIC_WORKSHOP_SERVICE_URL=${EXPO_PUBLIC_WORKSHOP_SERVICE_URL} \
    EXPO_PUBLIC_WS_URL=${EXPO_PUBLIC_WS_URL} \
    EXPO_PUBLIC_WORKSHOP_ADVISOR_ID=${EXPO_PUBLIC_WORKSHOP_ADVISOR_ID} \
    EXPO_PUBLIC_WORKSHOP_FOREMAN_ID=${EXPO_PUBLIC_WORKSHOP_FOREMAN_ID} \
    EXPO_PUBLIC_WORKSHOP_TECHNICIAN_ID=${EXPO_PUBLIC_WORKSHOP_TECHNICIAN_ID}

# Ignore any local .env files and export as static SPA ("single") inside build container
RUN rm -f .env .env.local .env.development .env.production && \
    node -e ' \
const fs = require("fs"); \
const cfg = JSON.parse(fs.readFileSync("app.json", "utf8")); \
cfg.expo = cfg.expo || {}; \
cfg.expo.name = "Mekong Auto 3S"; \
cfg.expo.web = Object.assign({}, cfg.expo.web || {}, { output: "single" }); \
fs.writeFileSync("app.json", JSON.stringify(cfg, null, 2) + "\n"); \
' && \
    npx expo export --platform web --output-dir dist && \
    cp assets/images/icon.png dist/apple-touch-icon.png && \
    cp assets/images/brand/favicon.png dist/icon-192.png && \
    node -e ' \
const fs = require("fs"); \
const manifest = { \
  name: "Mekong Auto 3S", \
  short_name: "Mekong 3S", \
  start_url: "/", \
  display: "standalone", \
  background_color: "#0F172A", \
  theme_color: "#0F172A", \
  icons: [ \
    { src: "/icon-192.png", sizes: "192x192", type: "image/png" }, \
    { src: "/apple-touch-icon.png", sizes: "512x512", type: "image/png" } \
  ] \
}; \
fs.writeFileSync("dist/manifest.json", JSON.stringify(manifest, null, 2) + "\n"); \
let html = fs.readFileSync("dist/index.html", "utf8"); \
html = html.replace(/<title>.*?<\/title>/i, "<title>Mekong Auto 3S</title>"); \
const pwaTags = [ \
  "<meta name=\"apple-mobile-web-app-capable\" content=\"yes\" />", \
  "<meta name=\"mobile-web-app-capable\" content=\"yes\" />", \
  "<meta name=\"apple-mobile-web-app-status-bar-style\" content=\"black-translucent\" />", \
  "<meta name=\"apple-mobile-web-app-title\" content=\"Mekong Auto 3S\" />", \
  "<meta name=\"theme-color\" content=\"#0F172A\" />", \
  "<link rel=\"apple-touch-icon\" href=\"/apple-touch-icon.png\" />", \
  "<link rel=\"manifest\" href=\"/manifest.json\" />" \
].join("\n    "); \
if (!html.includes("apple-mobile-web-app-capable")) { \
  html = html.replace("</head>", "    " + pwaTags + "\n  </head>"); \
} \
fs.writeFileSync("dist/index.html", html, "utf8"); \
'

FROM nginxinc/nginx-unprivileged:1.27-alpine

RUN printf '%s\n' \
  'server {' \
  '    listen 8080;' \
  '    server_name _;' \
  '    root /usr/share/nginx/html;' \
  '    index index.html;' \
  '' \
  '    location = /index.html {' \
  '        add_header Cache-Control "no-cache, no-store, must-revalidate";' \
  '    }' \
  '' \
  '    location /_expo/static/ {' \
  '        expires 30d;' \
  '        add_header Cache-Control "public, immutable";' \
  '    }' \
  '' \
  '    location /assets/ {' \
  '        expires 30d;' \
  '        add_header Cache-Control "public, immutable";' \
  '    }' \
  '' \
  '    location / {' \
  '        try_files $uri $uri/ /index.html;' \
  '    }' \
  '}' > /etc/nginx/conf.d/default.conf

COPY --from=build --chown=101:101 /app/dist /usr/share/nginx/html

USER 101
EXPOSE 8080
CMD ["nginx", "-g", "daemon off;"]

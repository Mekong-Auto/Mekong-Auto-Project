# syntax=docker/dockerfile:1.7
# =============================================================================
# MEKONG AUTO 3S - FRONTEND PORTAL SERVER DOCKERFILE (SV10 DEVOPS)
# Extends frontend build with compile-time VITE_* URLs for HTTPS deployment
# without modifying frontend/ source files.
# Build context: ../../frontend
# =============================================================================
FROM node:22-alpine AS build
WORKDIR /app

COPY package.json package-lock.json tsconfig.base.json ./
COPY packages ./packages
COPY apps/customer-portal/package.json ./apps/customer-portal/package.json
COPY apps/staff-portal/package.json ./apps/staff-portal/package.json
COPY apps/admin-portal/package.json ./apps/admin-portal/package.json

RUN --mount=type=cache,id=npm-cache,target=/root/.npm,sharing=locked \
    npm ci --fetch-retries=5 --fetch-retry-mintimeout=2000 --fetch-retry-maxtimeout=15000

ARG PORTAL_APP=staff-portal
ARG VITE_AUTH_API_URL=https://api.mekongauto3s.id.vn
ARG VITE_SALES_API_URL=https://api.mekongauto3s.id.vn
ARG VITE_VEHICLE_API_URL=https://api.mekongauto3s.id.vn
ARG VITE_WORKSHOP_API_URL=https://api.mekongauto3s.id.vn
ARG VITE_PARTS_API_URL=https://api.mekongauto3s.id.vn
ARG VITE_FINANCE_API_URL=https://api.mekongauto3s.id.vn
ARG VITE_WS_URL=wss://api.mekongauto3s.id.vn
ARG VITE_CUSTOMER_PORTAL_URL=https://mekongauto3s.id.vn
ARG VITE_STAFF_PORTAL_URL=https://staff.mekongauto3s.id.vn
ARG VITE_ADMIN_PORTAL_URL=https://admin.mekongauto3s.id.vn

ENV VITE_AUTH_API_URL=${VITE_AUTH_API_URL} \
    VITE_SALES_API_URL=${VITE_SALES_API_URL} \
    VITE_VEHICLE_API_URL=${VITE_VEHICLE_API_URL} \
    VITE_WORKSHOP_API_URL=${VITE_WORKSHOP_API_URL} \
    VITE_PARTS_API_URL=${VITE_PARTS_API_URL} \
    VITE_FINANCE_API_URL=${VITE_FINANCE_API_URL} \
    VITE_WS_URL=${VITE_WS_URL} \
    VITE_CUSTOMER_PORTAL_URL=${VITE_CUSTOMER_PORTAL_URL} \
    VITE_STAFF_PORTAL_URL=${VITE_STAFF_PORTAL_URL} \
    VITE_ADMIN_PORTAL_URL=${VITE_ADMIN_PORTAL_URL}

COPY apps/${PORTAL_APP} ./apps/${PORTAL_APP}

# Compatibility shim (auto-skips once frontend/packages/config/src/env.ts switches to static import.meta.env):
# Vite production builds only inline static import.meta.env.VITE_* accesses, not dynamic meta.env?.[key].
RUN node -e ' \
const fs = require("fs"); \
const file = "packages/config/src/env.ts"; \
const src = fs.readFileSync(file, "utf8"); \
if (src.includes("meta.env?.[key]")) { \
  const shim = [ \
    "const staticEnv: Record<string, string | undefined> = {", \
    "  VITE_AUTH_API_URL: import.meta.env.VITE_AUTH_API_URL,", \
    "  VITE_SALES_API_URL: import.meta.env.VITE_SALES_API_URL,", \
    "  VITE_VEHICLE_API_URL: import.meta.env.VITE_VEHICLE_API_URL,", \
    "  VITE_WORKSHOP_API_URL: import.meta.env.VITE_WORKSHOP_API_URL,", \
    "  VITE_PARTS_API_URL: import.meta.env.VITE_PARTS_API_URL,", \
    "  VITE_FINANCE_API_URL: import.meta.env.VITE_FINANCE_API_URL,", \
    "  VITE_WS_URL: import.meta.env.VITE_WS_URL,", \
    "};", \
    "const read = (key: string, fallback: string): string => {", \
    "  const meta = import.meta as ImportMeta & { env?: Record<string, string | undefined> };", \
    "  const value = staticEnv[key] ?? meta.env?.[key];", \
    "  return value || fallback;", \
    "};", \
  ].join("\n"); \
  const updated = src.replace(/const read = [\s\S]*?return value \?\? fallback;\r?\n\};/, shim); \
  if (updated === src) { throw new Error("Failed to apply static env shim to " + file); } \
  fs.writeFileSync(file, updated, "utf8"); \
  console.log("[frontend.server.Dockerfile] Applied static import.meta.env shim to", file); \
} else { \
  console.log("[frontend.server.Dockerfile] env.ts already uses static import.meta.env; shim skipped."); \
}'

RUN npm run build --workspace=apps/${PORTAL_APP}

FROM nginxinc/nginx-unprivileged:1.27-alpine
ARG PORTAL_APP=staff-portal

COPY --chown=101:101 apps/${PORTAL_APP}/nginx.conf /etc/nginx/conf.d/default.conf
RUN sed -i 's/\r$//; s/listen[[:space:]]\+80;/listen 8080;/g' /etc/nginx/conf.d/default.conf
COPY --from=build --chown=101:101 /app/apps/${PORTAL_APP}/dist /usr/share/nginx/html

USER 101
EXPOSE 8080
CMD ["nginx", "-g", "daemon off;"]

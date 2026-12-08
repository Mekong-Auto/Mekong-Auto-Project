# =============================================================================
# MEKONG AUTO 3S - FRONTEND PORTAL SERVER DOCKERFILE (SV10 DEVOPS)
# Extends frontend build with compile-time VITE_* URLs for HTTPS deployment
# without modifying frontend/ source files.
# Build context: ../../frontend
# =============================================================================
FROM node:22-alpine AS build
WORKDIR /app

ARG PORTAL_APP=staff-portal
ARG VITE_AUTH_API_URL=https://api.mekongauto3s.id.vn
ARG VITE_SALES_API_URL=https://api.mekongauto3s.id.vn
ARG VITE_VEHICLE_API_URL=https://api.mekongauto3s.id.vn
ARG VITE_WORKSHOP_API_URL=https://api.mekongauto3s.id.vn
ARG VITE_PARTS_API_URL=https://api.mekongauto3s.id.vn
ARG VITE_FINANCE_API_URL=https://api.mekongauto3s.id.vn
ARG VITE_WS_URL=wss://api.mekongauto3s.id.vn

ENV VITE_AUTH_API_URL=${VITE_AUTH_API_URL} \
    VITE_SALES_API_URL=${VITE_SALES_API_URL} \
    VITE_VEHICLE_API_URL=${VITE_VEHICLE_API_URL} \
    VITE_WORKSHOP_API_URL=${VITE_WORKSHOP_API_URL} \
    VITE_PARTS_API_URL=${VITE_PARTS_API_URL} \
    VITE_FINANCE_API_URL=${VITE_FINANCE_API_URL} \
    VITE_WS_URL=${VITE_WS_URL}

COPY package.json package-lock.json tsconfig.base.json ./
COPY packages ./packages
COPY apps/customer-portal/package.json ./apps/customer-portal/package.json
COPY apps/staff-portal/package.json ./apps/staff-portal/package.json
COPY apps/admin-portal/package.json ./apps/admin-portal/package.json

RUN npm ci

COPY apps/${PORTAL_APP} ./apps/${PORTAL_APP}

RUN npm run build --workspace=apps/${PORTAL_APP}

FROM nginx:1.27-alpine
ARG PORTAL_APP=staff-portal

COPY apps/${PORTAL_APP}/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/${PORTAL_APP}/dist /usr/share/nginx/html

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]

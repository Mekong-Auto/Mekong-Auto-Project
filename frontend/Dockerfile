# syntax=docker/dockerfile:1.7
# =============================================================================
# MEKONG AUTO 3S - FRONTEND PORTAL DOCKERFILE (React 19.3 + Vite + Nginx)
# Build context: ../../frontend
# =============================================================================
FROM node:22-alpine AS build
WORKDIR /app

COPY package.json package-lock.json tsconfig.base.json ./
COPY packages ./packages
COPY apps/customer-portal/package.json ./apps/customer-portal/package.json
COPY apps/staff-portal/package.json ./apps/staff-portal/package.json
COPY apps/admin-portal/package.json ./apps/admin-portal/package.json

RUN --mount=type=cache,id=npm-cache,target=/root/.npm,sharing=locked npm ci

ARG PORTAL_APP=staff-portal

COPY apps/${PORTAL_APP} ./apps/${PORTAL_APP}

RUN npm run build --workspace=apps/${PORTAL_APP}

FROM nginx:1.27-alpine
ARG PORTAL_APP=staff-portal

COPY apps/${PORTAL_APP}/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/${PORTAL_APP}/dist /usr/share/nginx/html

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]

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

RUN --mount=type=cache,id=npm-cache,target=/root/.npm,sharing=locked \
    npm ci --fetch-retries=5 --fetch-retry-mintimeout=2000 --fetch-retry-maxtimeout=15000

ARG PORTAL_APP=staff-portal
ARG VITE_CUSTOMER_PORTAL_URL=http://localhost:5173
ARG VITE_STAFF_PORTAL_URL=http://localhost:5174
ARG VITE_ADMIN_PORTAL_URL=http://localhost:5175

ENV VITE_CUSTOMER_PORTAL_URL=${VITE_CUSTOMER_PORTAL_URL}
ENV VITE_STAFF_PORTAL_URL=${VITE_STAFF_PORTAL_URL}
ENV VITE_ADMIN_PORTAL_URL=${VITE_ADMIN_PORTAL_URL}

COPY apps/${PORTAL_APP} ./apps/${PORTAL_APP}

RUN npm run build --workspace=apps/${PORTAL_APP}

FROM nginxinc/nginx-unprivileged:1.27-alpine
ARG PORTAL_APP=staff-portal
ARG VITE_CUSTOMER_PORTAL_URL=http://localhost:5173
ARG VITE_STAFF_PORTAL_URL=http://localhost:5174
ARG VITE_ADMIN_PORTAL_URL=http://localhost:5175

ENV VITE_CUSTOMER_PORTAL_URL=${VITE_CUSTOMER_PORTAL_URL}
ENV VITE_STAFF_PORTAL_URL=${VITE_STAFF_PORTAL_URL}
ENV VITE_ADMIN_PORTAL_URL=${VITE_ADMIN_PORTAL_URL}

COPY --chown=101:101 apps/${PORTAL_APP}/nginx.conf /etc/nginx/conf.d/default.conf
RUN sed -i 's/\r$//; s/listen[[:space:]]\+80;/listen 8080;/g' /etc/nginx/conf.d/default.conf
COPY --from=build --chown=101:101 /app/apps/${PORTAL_APP}/dist /usr/share/nginx/html

USER 101
EXPOSE 8080
CMD ["nginx", "-g", "daemon off;"]

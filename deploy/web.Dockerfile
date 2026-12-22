FROM node:22-alpine AS build
WORKDIR /app
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ .
ARG VITE_SENTRY_DSN=""
RUN VITE_SENTRY_DSN=$VITE_SENTRY_DSN npm run build

FROM python:3.12-slim AS static
WORKDIR /app
COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/ .
RUN DJANGO_SECRET_KEY=build-only python manage.py collectstatic --noinput

FROM caddy:2-alpine
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv
COPY --from=static /app/staticfiles /srv/static

FROM node:26-alpine AS frontend
WORKDIR /app/frontend
RUN npm install -g pnpm@12.30.1
COPY frontend/package.json frontend/pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY frontend/ .
COPY TemplateProject/window/frontend/src/win/event.js /app/TemplateProject/window/frontend/src/win/event.js
RUN pnpm run build

FROM nginx:alpine-slim
COPY --from=frontend /app/frontend/dist /usr/share/nginx/html/
EXPOSE 80

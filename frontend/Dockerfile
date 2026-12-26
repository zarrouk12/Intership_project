# 1. Construction de l'interface
FROM node:24-alpine AS build

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

# 2. Image servie : nginx sans privilège, sans Node ni code source
FROM nginxinc/nginx-unprivileged:1.30-alpine

COPY nginx/security-headers.conf /etc/nginx/security-headers.conf
COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html

# Adresse d'un éventuel proxy HTTPS placé devant nginx ; par défaut, aucun n'est cru.
ENV REAL_IP_FROM=127.0.0.1

EXPOSE 8080

HEALTHCHECK --interval=10s --timeout=5s --start-period=5s --retries=5 \
    CMD ["wget", "-q", "-O", "/dev/null", "http://127.0.0.1:8080/"]

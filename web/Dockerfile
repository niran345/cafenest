FROM node:22-alpine AS build
WORKDIR /app
COPY package.json ./
RUN npm install
COPY . .
RUN npm run build

FROM nginx:1.27-alpine
COPY --from=build /app/dist /usr/share/nginx/html
# PWA: never cache the service worker / config so updates roll out instantly
RUN printf 'server {\n listen 80;\n root /usr/share/nginx/html;\n location = /sw.js { add_header Cache-Control "no-cache"; }\n location = /config.js { add_header Cache-Control "no-cache"; }\n location / { try_files $uri /index.html; }\n}\n' > /etc/nginx/conf.d/default.conf
EXPOSE 80

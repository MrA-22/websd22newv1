FROM node:20-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm install --no-audit --no-fund

FROM node:20-alpine AS build
WORKDIR /app
# NEXT_PUBLIC_* ditanam saat build → isi lewat --build-arg / Environment di hosting
ARG NEXT_PUBLIC_API_URL
ARG NEXT_PUBLIC_EMAILJS_SERVICE
ARG NEXT_PUBLIC_EMAILJS_TEMPLATE
ARG NEXT_PUBLIC_EMAILJS_PUBLIC_KEY
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL \
    NEXT_PUBLIC_EMAILJS_SERVICE=$NEXT_PUBLIC_EMAILJS_SERVICE \
    NEXT_PUBLIC_EMAILJS_TEMPLATE=$NEXT_PUBLIC_EMAILJS_TEMPLATE \
    NEXT_PUBLIC_EMAILJS_PUBLIC_KEY=$NEXT_PUBLIC_EMAILJS_PUBLIC_KEY \
    NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:20-alpine AS run
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
RUN addgroup -S app && adduser -S app -G app
COPY --from=build /app/public ./public
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
USER app
EXPOSE 3000
CMD ["node", "server.js"]

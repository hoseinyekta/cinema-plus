FROM node:22-alpine AS base
WORKDIR /app
RUN apk add --no-cache libc6-compat

FROM base AS deps
COPY package.json package-lock.json* ./
RUN npm ci

FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
# ساخت به DATABASE_URL نیاز ندارد؛ مقدار ساختگی فقط برای عبور از بررسی ماژول است
RUN DATABASE_URL=postgresql://build:build@localhost:5432/build npm run build

FROM base AS run
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
COPY --from=build /app ./
RUN mkdir -p /app/uploads
VOLUME ["/app/uploads"]
EXPOSE 3000
# اسکیما را اعمال می‌کند؛ Seed هنگام بالا آمدن سرور (instrumentation) در صورت خالی بودن دیتابیس اجرا می‌شود
CMD ["sh", "-c", "npx drizzle-kit push --config=drizzle.docker.config.ts --force && npm run start"]

# LabLens — multi-stage production image
# Runtime: node + better-sqlite3 + tesseract.js (eng/ara traineddata baked in)

FROM node:20-slim AS deps
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ ca-certificates curl \
  && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci

FROM node:20-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:20-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=8123
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl \
  && rm -rf /var/lib/apt/lists/*

# OCR language data (tesseract.js official CDN)
RUN mkdir -p /app/tessdata \
  && curl -fsSL -o /app/tessdata/eng.traineddata.gz https://tessdata.projectnaptha.com/4.0.0/eng.traineddata.gz \
  && curl -fsSL -o /app/tessdata/ara.traineddata.gz https://tessdata.projectnaptha.com/4.0.0/ara.traineddata.gz

COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/.next ./.next
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/next.config.ts ./next.config.ts
COPY --from=build /app/tsconfig.json ./tsconfig.json
COPY --from=build /app/public ./public
COPY --from=build /app/scripts ./scripts

RUN mkdir -p /app/data && chown -R node:node /app/data /app/tessdata
EXPOSE 8123
USER node
CMD ["npm", "run", "start"]

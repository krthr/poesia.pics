FROM node:26-alpine AS base

RUN apk add --no-cache curl

FROM base AS build-tools
RUN apk add --no-cache python3 py3-setuptools make g++

# ----------------------------
# Stage 1: Install all dependencies
# ----------------------------
FROM build-tools AS deps
WORKDIR /app
COPY package*.json ./
RUN npm ci

# ----------------------------
# Stage 2: Build the application
# ----------------------------
FROM deps AS build
WORKDIR /app
COPY . .
RUN node ace build

# ----------------------------
# Stage 3: Install production dependencies
# ----------------------------
FROM build-tools AS prod-deps
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev

# ----------------------------
# Stage 4: Production runtime
# ----------------------------
FROM base AS production
WORKDIR /app
ENV NODE_ENV=production

COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=build /app/build ./

EXPOSE 3333
CMD ["node", "bin/server.js"]

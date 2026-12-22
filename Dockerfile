FROM node:24-bookworm-slim AS build
WORKDIR /build
COPY package.json package-lock.json .npmrc ./
RUN npm ci
COPY . .
RUN node standalone/build.mjs

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production BIND_ADDRESS=0.0.0.0 PORT=3000 DATA_DIR=/data
COPY --from=build /build/dist/node/ ./
COPY drizzle/*.sql ./drizzle/
USER node
EXPOSE 3000
CMD ["node", "server.mjs"]

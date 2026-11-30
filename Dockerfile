# syntax=docker/dockerfile:1.7
#
# Tillset web image: Next.js standalone output on Node 22, running as the unprivileged `node`
# user. Fly builds it remotely (`fly deploy --remote-only`); see fly.toml and docs/deploy.md.
#
# Requires `output: "standalone"` in next.config.ts. The build stops with a clear error if
# .next/standalone is missing.

ARG NODE_IMAGE=node:22-bookworm-slim

# ---------------------------------------------------------------- deps
FROM ${NODE_IMAGE} AS deps
# git: @sebbers/storefront-contracts is a GitHub dependency. Its lockfile entry says git+ssh;
# there are no SSH keys in a build, so fetch public GitHub repos over HTTPS instead.
RUN apt-get update \
 && apt-get install -y --no-install-recommends git ca-certificates \
 && rm -rf /var/lib/apt/lists/* \
 && git config --global url."https://github.com/".insteadOf "ssh://git@github.com/"
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci --no-audit --no-fund

# ---------------------------------------------------------------- build
FROM deps AS build
COPY . .

# API_URL is needed twice, and fly.toml passes it once, as a build arg ([build.args]):
# - at BUILD time: Next evaluates next.config.ts during `next build` and bakes the /api/*
#   rewrite's destination into the output (setting it later changes nothing for the rewrite);
# - at RUN time: Server Components and Server Functions call the API directly through
#   process.env.API_URL (src/lib/server-api.ts), falling back to localhost:8000 without it.
# So the runtime stage below re-declares the arg and sets it in the image's ENV too, and the
# two can never disagree. Changing it means rebuilding.
ARG API_URL
# Browser-visible settings are inlined into the client bundle at build time too. None are used
# yet; when the checkout page needs Stripe.js, pass the publishable key (pk_test_..., not a
# secret) the same way.
ARG NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=""
ENV API_URL=${API_URL} \
    NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=${NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY} \
    NEXT_TELEMETRY_DISABLED=1 \
    NODE_ENV=production

RUN test -n "$API_URL" || { echo "error: build arg API_URL is required (fly.toml [build.args])" >&2; exit 1; }
# public/ is optional in the repo; the runtime stage copies it either way.
RUN mkdir -p public && npm run build
RUN test -f .next/standalone/server.js || { \
      echo 'error: .next/standalone/server.js missing: next.config.ts needs output: "standalone"' >&2; exit 1; }

# ---------------------------------------------------------------- runtime
FROM ${NODE_IMAGE} AS runtime
# The same build arg as above, for the server's runtime environment (see the build stage).
ARG API_URL
ENV API_URL=${API_URL} \
    NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
WORKDIR /app

# The standalone server plus the two folders it doesn't copy itself (Next's docs: they are
# meant for a CDN; here the server serves them). Owned by root, run as `node` (uid 1000, from
# the base image), so the process can't rewrite its own code. Next's image optimizer and ISR
# write under .next/cache, so that one directory belongs to node.
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
RUN mkdir -p .next/cache && chown node:node .next/cache

USER node
EXPOSE 3000
CMD ["node", "server.js"]

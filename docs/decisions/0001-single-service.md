# 0001: One service

**Context.** The brief suggests a Fastify API and separate dashboard, docs and hosted-auth apps, but also says to avoid microservices without need.
**Decision.** A single Next.js app serves the API (route handlers), dashboard (server components and server actions), docs and site. SDKs are separate packages.
**Consequences.** One deploy, one config, shared validation and types. Splitting is possible later because all API logic sits in `lib/` behind one dispatch table. Fastify is not used.

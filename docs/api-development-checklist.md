# Property Marketplace — API Development Checklist

**Backend-first MVP | Repository: `property-marketplace-api`**

Source of truth: [backend scope](backend-scope-and-features.md) → [API specifications](api-specs.md) → this checklist. No Next.js implementation or shared workspace packages. Each stage produces backend code, migrations where needed, tests and updated OpenAPI. All tasks start unchecked.

## Stage 0 — Specifications and planning

- [ ] Review the three canonical documents and resolve the implementation defaults in API spec §10.
- [ ] Confirm logical tables/enums, constraints, indexes, category applicability and lifecycle; design Prisma schema/ERD.
- [ ] Define API user stories and acceptance criteria; create GitHub Projects backlog (epic → story → task).
- [ ] Define backend repository conventions, module boundaries and `AGENTS.md`; record architecture decisions.
- [ ] Pin compatible Node.js/pnpm/NestJS/Prisma versions; document local setup; validate provider costs/limits against budget before committing to paid resources.

**Exit:** Approved scope, initial data design, API contracts and backlog. No implementation before resolving blockers.

## Stage 1 — Repository and API foundation

- [ ] Initialize independent NestJS TypeScript project using pnpm and Express.
- [ ] Configure GitHub repo, main/develop/feature branches, protected merges, Conventional Commits; ESLint, Prettier, Husky and lint-staged.
- [ ] Organize modules: auth, users, categories, listings, media, favorites, reports, admin, mail, health; common/config/database.
- [ ] Configure local Docker Compose PostgreSQL, environment files and validated ConfigModule; keep secrets out of Git.
- [ ] Configure Prisma client and migration workflow; isolated PostgreSQL test database and repeatable seeds.
- [ ] Add /api/v1 versioning, strict global validation, standardized errors/responses, pagination DTO, request IDs and Pino redaction.
- [ ] Add Helmet, explicit CORS config, body limits and initial throttling configuration.
- [ ] Configure Swagger/OpenAPI and export versioned API schema; restrict production documentation access as appropriate.
- [ ] Add Terminus liveness/readiness routes; GitHub Actions lint, type-check, test and build.
- [ ] Set up Jest/Supertest utilities and migration/integration smoke tests.

**Exit:** API starts locally, migrations and health checks succeed, CI passes and documentation renders.

## Stage 2 — Authentication (F01, F11)

- [ ] Implement User, AuthIdentity, RefreshSession and VerificationToken models, indexes and constraints.
- [ ] Build reusable mail module with Resend adapter and local/test transport.
- [ ] Implement email/password registration, normalization, Argon2id and generic duplicate-account response.
- [ ] Implement verification/resend and forgot/reset password with hashed single-use tokens, expiry and enumeration protections.
- [ ] Implement login, 15-minute JWT access, rotating 7-day refresh tokens and absolute session lifetime; token families and replay detection.
- [ ] Implement HttpOnly cookies, CSRF token route/middleware, origin validation, logout and session listing/revocation/logout-all.
- [ ] Implement Google OIDC authorization code + PKCE, state/nonce validation, verified email and explicit secure account linking.
- [ ] Implement access/verified-email/admin guards, active-account/session checks and auth throttles.
- [ ] Test invalid credentials, expired/replayed tokens, concurrent rotation, CSRF, email verification, OAuth collision/linking, session revocation and role escalation denial.

**Exit:** Auth endpoints in API spec §2 pass; users can authenticate without exposing tokens in JSON or weakening verified-email gates.

## Stage 3 — Users (F02)

- [ ] Implement private profile read/update, public safe profile projection and contact preference fields.
- [ ] Implement change password and account deactivation, recent reauth and revocation; no public email/phone.
- [ ] Provide avatar upload/remove via media adapter in Stage 5; complete public profile listing route in Stage 6.
- [ ] Implement secure admin provisioning, no public role mutation.
- [ ] Test profile field validation, user isolation, private DTO exclusions and deactivation.

**Exit:** User APIs work; deferred avatar/profile-listing routes are explicitly dependency-tracked.

## Stage 4 — Category and listing foundation (F03, F04)

- [ ] Create PropertyCategory and PropertyListing migrations and seed initial categories; category IDs, codes and active state replace a property-type enum.
- [ ] Implement public active categories and admin create/update/deactivate; validate fixed attribute vocabulary, audit changes (wire full audit in Stage 9).
- [ ] Implement listing write DTOs, partial drafts, conditional attributes, location/currency/price fields, billing period and contact consent.
- [ ] Implement own listings, own detail, create draft, edit, unpublish, complete and soft delete.
- [ ] Implement explicit lifecycle transitions and centralized public-visibility predicate, ownership guards, stable slug/ID.
- [ ] Implement publish validation, but keep publishing unavailable until media is integrated; no incomplete listing becomes public.
- [ ] Test category deactivation, draft validation, ownership, soft deletion, invalid states, consent and publication prerequisites.

**Exit:** Draft/listing lifecycle and category management work. Publication depends on Stage 5; no admin approval requirement.

## Stage 5 — Media and publishing (F05, F04)

- [ ] Create PropertyMedia schema; unique ordering, single-cover constraint and capacity reservation/concurrency protection.
- [ ] Configure isolated R2 buckets/credentials via AWS SDK v3; use test storage adapter for automated tests.
- [ ] Implement NestJS multipart upload, JPEG/PNG/WebP content validation, 5 MB cap, safe decoding and dimension limits.
- [ ] Implement Sharp resize/compress to WebP (≤1920 px longest side), metadata stripping, safe key generation and object persistence.
- [ ] Implement media reorder, cover selection, deletion, failed upload rollback and durable/retriable orphan cleanup.
- [ ] Implement controlled delivery URLs for media and avatars; hide private listing assets, define caching/expiry behavior.
- [ ] Implement avatar upload/remove (2 MB input, 512×512 output) and complete Stage 3 deferred routes except public profile listings.
- [ ] Enable immediate publishing once all information, consent and 1–10 ready photos are valid; enforce invariants on edits/deletions.
- [ ] Test wrong file signature, oversized/decompression-bomb input, upload failures, concurrency cap, cover handling, private objects, orphan cleanup and publish/unpublish behavior.

**Exit:** Media + full listing APIs in §4 work; a valid submitted listing auto-publishes without review.

## Stage 6 — Public discovery (F06)

- [ ] Implement public list/detail, public profile listings and related listings using explicit safe DTOs.
- [ ] Implement PostgreSQL keyword search and filters (category/type/location/currency/price/billing period/attributes).
- [ ] Implement stable page-based pagination, newest/oldest/price sorting and currency/billing-period validation.
- [ ] Add query indexes and evaluate representative query plans; avoid N+1 queries.
- [ ] Test published-only visibility, hidden/inactive owners, private address/contact exclusion, pagination and numeric price handling.

**Exit:** Guests can discover and share published listings; response schemas are suitable for frontend integration.

## Stage 7 — Direct contact (F07)

- [ ] Implement GET /listings/:id/contact guarded by active account and verified email.
- [ ] Return only explicitly consented phone/email/allowlisted external messaging URL for visible listings.
- [ ] Validate contact consent changes; configure no-store and stricter access throttles; redact private values from logs.
- [ ] Test guest/unverified/suspended denial, hidden listing denial, contact changes, no public leakage, cache headers and throttles.

**Exit:** Users can contact posters outside the platform; no chat or transaction APIs.

## Stage 8 — Favorites (F08)

- [ ] Create Favorite composite uniqueness constraint.
- [ ] Implement list/save/remove endpoints with idempotent PUT/DELETE.
- [ ] Enforce listing visibility, owner-independent access and pagination; hide unavailable entries.
- [ ] Test duplicate concurrent saves, hidden listings, private contact exclusion and user isolation.

**Exit:** Authenticated users can manage saved properties safely.

## Stage 9 — Reports and moderation (F09)

- [ ] Create Report and immutable ModerationAction tables; partial unique pending-report constraint.
- [ ] Implement authenticated verified listing reports, allowed reasons, no self-report, duplicate and rate-limit protections.
- [ ] Implement admin report queue/detail, dismiss/resolve, listing removal/restoration and user suspend/unsuspend.
- [ ] Record admin actions atomically with changes, including category actions from Stage 4; retain audit history.
- [ ] Prevent owner bypass, invalid report references, and unsafe admin-account mutations; revoke suspended sessions.
- [ ] Test moderation transactions/rollback, report abuse, restore state, account visibility and authorization.

**Exit:** Reporting and moderation API contracts work with reliable audit history.

## Stage 10 — Admin API (F10)

- [ ] Implement admin dashboard counts, user/listing lists and details, filters/pagination and moderation history query.
- [ ] Complete admin category/report routes and DTOs; no frontend/admin UI implementation.
- [ ] Apply admin guards to every route, redacted response projections and stable search/order.
- [ ] Test non-admin denial, counts, filters, audit immutability, no token or private contact exposure.

**Exit:** Admins have all backend operations required for future admin portal integration.

## Stage 11 — API hardening and release verification

- [ ] Compare endpoint inventory and DTOs with API spec §2–9; reconcile drift and generate versioned OpenAPI JSON with examples/errors.
- [ ] Complete unit, integration and Supertest E2E coverage; target 80% business-logic coverage, with critical flows explicitly tested.
- [ ] Test end-to-end journey: register → verify → create draft → upload photos → publish → discover → verified contact → favorite → report → moderation.
- [ ] Test IDOR/ownership, privilege escalation, cookie/CSRF/CORS, session replay/revocation, mass assignment, upload security, contact privacy and database/transaction constraints.
- [ ] Test failure paths (R2/email/DB failures), timeouts, retry behavior, request limits, logs, health checks and representative query performance.
- [ ] Verify dependency vulnerabilities, migration rollback/recovery strategy and secret handling; no unresolved critical issues.
- [ ] Export test evidence and a Postman collection or OpenAPI import; document environment variables and frontend integration instructions.
- [ ] Review data retention/privacy and abuse-response policy; define purge/backup procedures before public release.

**Exit:** Full backend acceptance criteria, tests and CI pass; contract ready to consume from separate Next.js repo.

## Stage 12 — Staging, production readiness and backend handoff

- [ ] Prepare production-ready Dockerfile and environment templates; provision Neon, R2, Resend and Railway only after checking cost, quotas and permissions.
- [ ] Configure independent staging and production resources/secrets, allowlisted origins, HTTPS/DNS, OAuth callback URLs and transactional email domain verification.
- [ ] Deploy staging API, apply migrations, run seeds securely and smoke test; configure GitHub Actions deployment controls.
- [ ] Configure health/monitoring/Sentry, log redaction, backups, restore test, operational rate limits and storage cleanup.
- [ ] Review production readiness and get approval for deployment and public access; run post-deploy migration/health/auth/media smoke tests.
- [ ] Provide versioned OpenAPI contract, API base URLs, auth/CSRF flow, test accounts for staging (securely), known limitations and runbook to frontend development.
- [ ] Keep public marketplace launch gated on frontend completion, privacy/terms and user acceptance testing.

**Exit:** Backend ready for independent frontend integration. Backend completion is not equivalent to public marketplace launch.

## Definition of done — every stage

- [ ] Approved acceptance criteria and API/business rules met.
- [ ] Relevant failing tests written first, implementation makes them pass, code refactored without regressions.
- [ ] Migrations and constraints reviewed, API contracts/OpenAPI updated, security/privacy boundaries verified.
- [ ] Lint, type-check, test and build pass; actual test evidence recorded.
- [ ] PR reviewed against scope and merged only after CI passes; no unapproved scope expansion.

## Workflow per story (SDD + TDD)

1. Read the approved scope and endpoint contract.
2. Specify acceptance criteria and identify affected models, modules, dependencies and edge cases.
3. Write failing tests (Red).
4. Implement the smallest correct change (Green).
5. Refactor, update docs/OpenAPI and run regression tests.
6. Review against acceptance criteria, open PR and merge after quality gates.

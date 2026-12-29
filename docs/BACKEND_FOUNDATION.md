# Property Marketplace API — Backend Foundation Specification

**Scope:** Stage 1 (repository and API foundation). Read with ARCHITECTURE.md and DEVELOPMENT_CHECKLIST.md.

**Normative language:** MUST is mandatory, SHOULD is recommended unless justified, MAY is optional.

This specification records the latest approved foundation decisions; older references to pnpm, Jest, class-validator/class-transformer and response formats are superseded. Existing product routes, permissions, business rules, media and authentication requirements remain in the backend MVP specifications.

## BF-01 — Repository and configuration

- MUST use npm and commit the lockfile. Use npm ci for reproducible CI installs.
- MUST retain the NestJS TypeScript/Express boilerplate and organize code according to ARCHITECTURE.md.
- MUST maintain ESLint, Prettier, type checking and build scripts.
- MUST validate environment variables at startup using a Zod schema with @nestjs/config.
- MUST fail fast on missing/invalid required config, without printing secret values.
- MUST use typed, namespaced configuration (app, database, auth, storage as needed); application services MUST NOT read process.env directly.
- MUST commit .env.example with safe example values and exclude .env, .env.test and other real secrets.
- Deployment environments MUST inject secrets externally.

**Acceptance criteria:** Valid configuration starts the app; missing or malformed required variables cause startup failure; sample config documents requirements; secrets are absent from version control.

## BF-02 — Local PostgreSQL and Prisma

- MUST provide compose.yaml for local PostgreSQL with a pinned compatible image, persistent named volume and health check.
- SHOULD run NestJS natively via npm run start:dev; local DB access MUST not be unintentionally exposed to networks.
- MUST register a shared PrismaService in a database infrastructure module and manage its lifecycle, orderly shutdown and connectivity.
- MUST generate the Prisma client, version migrations, and use a repeatable migration workflow for local/test/deployed databases. SHOULD provide idempotent seed scripts when needed.
- MUST use DB constraints for integrity, UUID v7 IDs (except composite keys), snake_case database naming, and transactions where atomicity matters.
- MUST access persistence through contract-based repository injection. Prisma-generated internal models are allowed; API DTOs are separate.
- MUST NOT reset or modify non-test databases destructively without approval.

**Acceptance criteria:** Compose database becomes healthy; client generation succeeds; migration applies to a fresh PostgreSQL instance; connection and shutdown are verified; test DB is isolated from development and production.

## BF-03 — Testing foundation

Use Vitest, @nestjs/testing, Supertest, @vitest/coverage-v8 and PostgreSQL Testcontainers. Remove unused Jest configuration/dependencies only after equivalent Vitest functionality is verified.

| Suite | Purpose |
|---|---|
| Unit | Business logic and utility behavior; mock repository injection tokens |
| Integration | Real repositories, constraints, migrations, transactions |
| E2E | Boot the Nest application; test HTTP behavior through Supertest |

- MUST ensure TypeScript decorators and NestJS dependency-injection metadata work with the chosen Vitest transform.
- MUST isolate test database credentials and use a disposable PostgreSQL container for DB-backed suites.
- MUST apply migrations before database tests; isolate state per test or worker, avoid order dependence and clean up test resources even after failures.
- MUST run tests derived from acceptance criteria; SHOULD apply Red-Green-Refactor; MUST add regression coverage for fixes where applicable.
- MUST validate HTTP status, response shapes, negative cases and authorization where applicable.
- SHOULD target at least 80% lines/statements/functions and 75% branches initially (proposed baseline, confirm before enforcing CI coverage thresholds); meaningful critical-path coverage matters more than percentage.

**Acceptance criteria:** Independent unit, integration and E2E commands execute successfully; a DI smoke test works; isolated test database is migrated and cleaned up; no test accesses development or production data.

## BF-04 — Validation and DTOs

- MUST use Zod and nestjs-zod; derive DTOs using createZodDto().
- MUST register ZodValidationPipe globally.
- MUST define strict input allowlists for body, query and path parameters; reject unknown writable fields.
- MUST support explicit PATCH semantics (omitted versus null) in applicable features.
- MUST keep request/response DTOs separate from Prisma-generated models.
- SHOULD use explicit response schemas/serialization for safe output projection and align Swagger with actual envelopes.
- MUST NOT add class-validator/class-transformer as the validation mechanism.

**Acceptance criteria:** Valid input passes; invalid and unknown fields produce normalized 400 errors; invalid UUIDs and pagination inputs fail; successful API outputs cannot expose extra internal fields.

## BF-05 — REST conventions and response contracts

| Convention | Standard |
|---|---|
| Base URL | /api/v1 |
| Versioning | URI-based using NestJS versioning |
| Resources | Plural kebab-case |
| JSON fields | camelCase |
| Database fields | snake_case |
| IDs | UUID v7 |
| Timestamps | ISO 8601 UTC |
| Pagination | Offset/page-based, default 20, max 100 |
| Ordering | Deterministic; stable ID tie-breaker |

The approved success envelope:

```json
{
  "success": true,
  "message": "Listing retrieved successfully",
  "data": {}
}
```

Paginated response:

```json
{
  "success": true,
  "message": "Listings retrieved successfully",
  "data": [],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 100,
    "totalPages": 5
  }
}
```

- MUST use a global response interceptor; do not duplicate envelopes or wrap existing envelopes twice.
- MUST preserve correct HTTP status and headers; 204 responses MUST remain bodyless, and redirects must not be wrapped.
- MUST use deterministic ordering and enforce page >= 1, limit 1–100; return an empty array when no items match.
- MUST preserve approved endpoint names (e.g. /listings, not /properties). Example messages are illustrative.
- Monetary/area decimal values MUST be serialized as strings where specified by the API contract.

**Acceptance criteria:** Single and collection responses match the envelope; pagination metadata and limits are accurate; 204 and redirects retain transport semantics; existing route names remain unchanged.

## BF-06 — Exception handling

- MUST use custom application/domain errors for business failures, independent of HTTP; NestJS HTTP exceptions MAY be used for transport-level concerns.
- MUST use a global exception filter to normalize Zod errors, application errors, supported HTTP exceptions and unexpected failures.
- MUST return stable machine-readable codes; preserve existing feature-specific codes and status mappings.
- MUST translate expected persistence errors without leaking SQL, stack traces or infrastructure details. Unexpected errors use generic client messages and are logged securely.

Approved error envelope:

```json
{
  "success": false,
  "statusCode": 400,
  "code": "VALIDATION_ERROR",
  "message": "Validation failed",
  "errors": [
    {
      "field": "title",
      "message": "Title is required"
    }
  ],
  "timestamp": "2026-12-30T00:00:00Z",
  "path": "/api/v1/listings"
}
```

Retain the older API specification's correlation requirement by including requestId in the final error contract and response request-ID header. The older details array is replaced by errors; preserve machine-readable per-field codes where meaningful. This compatibility consolidation is an implementation proposal to confirm before finalizing the contract. Non-validation errors SHOULD omit errors if no safe field details exist. Path MUST exclude sensitive query values.

| HTTP status | Examples |
|---|---|
| 400 | VALIDATION_ERROR, INVALID_QUERY |
| 401 | AUTH_REQUIRED, INVALID_CREDENTIALS |
| 403 | FORBIDDEN, EMAIL_NOT_VERIFIED |
| 404 | NOT_FOUND |
| 409 | INVALID_LISTING_STATE, MEDIA_LIMIT_REACHED |
| 413 | PAYLOAD_TOO_LARGE |
| 415 | UNSUPPORTED_MEDIA_TYPE |
| 429 | RATE_LIMITED |
| 500 / 503 | INTERNAL_ERROR / SERVICE_UNAVAILABLE |

**Acceptance criteria:** Known errors return matching status/code; validation errors identify safe field details; unknown exceptions return generic 500; correlation and redacted logging work; no stack or secret appears in responses.

## BF-07 — Structured logging

- MUST use nestjs-pino; pino-pretty for readable local development and structured JSON in production.
- MUST attach a request correlation ID to every HTTP request, logs and response header; validate or generate inbound IDs.
- MUST redact passwords, cookies, authorization headers, tokens, OAuth codes, private contacts and other sensitive fields. Do not log raw request bodies by default.
- MUST log unexpected errors with useful internal stack traces while redacting secrets.
- SHOULD include method, sanitized path, status, duration and correlation ID.

**Acceptance criteria:** Requests can be traced end-to-end; development logs are readable and production logs structured; secret-bearing fixtures are absent from captured logs.

## BF-08 — API documentation

- MUST configure Swagger/OpenAPI and nestjs-zod integration for versioned routes.
- MUST document DTOs, actual response envelopes, errors, status codes, pagination and applicable cookie/CSRF/multipart contracts.
- MUST disable docs in production by default; explicit enablement requires controlled access.
- SHOULD export a versioned OpenAPI artifact and verify against implemented routes.

**Acceptance criteria:** Local docs render; generated schemas correspond to runtime validation and serialization; production docs are not publicly available by default.

## BF-09 — Security baseline

- MUST enable Helmet, an environment-based explicit CORS allowlist, bounded request body sizes and @nestjs/throttler.
- MUST use explicit origins for credentialed CORS. Authentication implementation MUST retain approved cookie/CSRF protections; CORS alone is not CSRF protection.
- MUST use parameterized Prisma queries and enforce DTO allowlists.
- MUST configure trusted proxy handling explicitly; do not trust arbitrary forwarded IP headers.
- MUST return 429 for rate-limit violations, with Retry-After when available.
- MUST make throttles configurable; proposed limits approved for foundation configuration:

| Category | Requests per minute |
|---|---:|
| General API | 100 |
| Login | 5 |
| Registration | 5 |
| Password reset | 3 |
| Media upload | 10 |

Initial in-memory limiter is sufficient for one application instance; distributed rate limiting is a later requirement if scaling horizontally. Feature-specific account/IP limits and upload validation are implemented with their features. Exact body size limits and trusted proxy topology are environment-specific decisions to confirm.

**Acceptance criteria:** Security headers present; disallowed origins receive no permissive CORS headers; oversized requests return 413; repeated requests hit limits; secrets are not leaked.

## BF-10 — Health and operational readiness

Use Terminus. Preserve the existing health route names under the versioned API:

| Method | Path | Expected result |
|---|---|---|
| GET | /api/v1/health/live | 200 minimal liveness |
| GET | /api/v1/health/ready | 200 when ready; 503 when DB unavailable |

- Liveness MUST NOT depend on transient DB connectivity; readiness MUST verify database connectivity with a bounded timeout.
- Health endpoints MUST NOT expose credentials, internal hostnames or stack traces.
- Health response shapes MUST be documented and tested; use standardized envelopes unless infrastructure probe requirements justify an explicit exception.

**Acceptance criteria:** Healthy app returns 200 for both probes; database outage returns readiness 503 while liveness remains 200; payloads contain minimal safe status.

## BF-11 — CI and completion

- MUST run npm ci, lint, type checking, unit/integration/E2E tests and build in GitHub Actions (isolated Docker-capable runner for Testcontainers).
- MUST verify migrations and generated OpenAPI.
- MUST record actual results; do not mark acceptance criteria done merely because a file exists.
- MUST reconcile existing EP01 stories/tasks with these requirements rather than creating duplicates. GitHub changes require separate authorization.
- MUST complete foundation verification before beginning authentication and other business functionality.

**Remaining implementation decisions:** compatible dependency versions, exact body limit, final error-field/correlation compatibility, CI threshold enforcement, production proxy/CORS topology and non-foundation provider settings. Resolve affected decisions before implementing corresponding tasks, not by silently inventing requirements.

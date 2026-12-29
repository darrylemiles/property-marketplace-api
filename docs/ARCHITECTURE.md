# Property Marketplace API — Architecture

**Status:** Approved foundation decisions | **Repository:** property-marketplace-api

## 1. Scope and authority

This document defines project-specific architecture. Follow repository AGENTS.md for engineering conduct and the existing backend scope/API specifications for business rules. Newer approved foundation decisions supersede conflicting technical choices in older documents (npm instead of pnpm, Vitest instead of Jest, nestjs-zod instead of class-validator/class-transformer, and the response envelopes in BACKEND_FOUNDATION.md). Do not change product scope or endpoint names without approval.

## 2. Architectural principles

- MUST use a feature-based modular monolith with lightweight layering.
- MUST follow SOLID, DRY, separation of concerns and dependency inversion.
- MUST prefer simple, maintainable code over speculative abstractions.
- MUST use contract-based repositories and NestJS dependency injection.
- MUST NOT introduce generic base repositories, microservices or distributed infrastructure without a demonstrated need and approval.
- SHOULD introduce folders and abstractions only when needed.

## 3. Technology decisions

| Area | Standard |
|---|---|
| Runtime | Node.js, TypeScript, NestJS, Express |
| Package manager | npm; commit package-lock.json |
| Database | PostgreSQL, Prisma ORM and Migrate |
| Local database | Docker Compose; NestJS runs natively |
| Validation | Zod, nestjs-zod |
| Configuration | @nestjs/config, Zod environment validation |
| Logging | nestjs-pino; pino-pretty locally |
| Testing | Vitest, @nestjs/testing, Supertest, Testcontainers, @vitest/coverage-v8 |
| API | REST, URI versioning, Swagger/OpenAPI |
| Security | Helmet, @nestjs/throttler, CORS allowlist, request limits |
| Health | Terminus, liveness and readiness |
| Workflow | Spec-driven development and test-driven development |

Feature-specific technology and hosting choices remain governed by the existing MVP scope. Production infrastructure is outside this foundation implementation.

## 4. Directory structure

```text
property-marketplace-api/
├── docs/
│   ├── ARCHITECTURE.md
│   ├── BACKEND_FOUNDATION.md
│   └── DEVELOPMENT_CHECKLIST.md
├── prisma/
│   ├── migrations/
│   ├── schema.prisma
│   └── seed.ts
├── src/
│   ├── common/
│   │   ├── constants/
│   │   ├── decorators/
│   │   ├── exceptions/
│   │   ├── filters/
│   │   ├── guards/
│   │   ├── interceptors/
│   │   ├── pipes/
│   │   ├── types/
│   │   └── utils/
│   ├── config/
│   ├── infrastructure/
│   │   ├── database/
│   │   ├── logger/
│   │   └── storage/
│   ├── modules/
│   │   ├── auth/
│   │   ├── users/
│   │   ├── categories/
│   │   ├── listings/
│   │   ├── media/
│   │   ├── favorites/
│   │   ├── reports/
│   │   ├── admin/
│   │   ├── mail/
│   │   └── health/
│   ├── app.module.ts
│   └── main.ts
├── test/
│   ├── integration/
│   ├── e2e/
│   ├── fixtures/
│   ├── helpers/
│   └── setup/
├── compose.yaml
├── vitest.config.ts
├── vitest.integration.config.ts
├── vitest.e2e.config.ts
├── .env.example
├── .gitignore
├── AGENTS.md
├── package.json
└── package-lock.json
```

This is a target layout, not a requirement to generate empty modules. Use listings as the feature name to match existing API contracts.

## 5. Feature anatomy

```text
listings/
├── contracts/
│   └── listings.repository.interface.ts
├── repositories/
│   └── listings.repository.ts
├── schemas/
├── dto/
├── errors/
├── listings.constants.ts
├── listings.controller.ts
├── listings.service.ts
├── listings.service.spec.ts
└── listings.module.ts
```

| Layer | Responsibility |
|---|---|
| Controller | HTTP routing, DTOs, status codes, delegation |
| Service | Business policies, authorization-sensitive rules, orchestration |
| Repository contract | Explicit domain-specific persistence capabilities |
| Repository implementation | Prisma queries, persistence and data access |
| Schema | Zod validation and schema definitions |
| DTO | API contracts derived from schemas; explicit safe output projection |
| Module | Dependency registration and public exports |
| Application error | Transport-independent business failure |

## 6. Dependency flow and boundaries

```mermaid
flowchart TD
  A[Controller] --> B[Service]
  B --> C[Repository contract]
  D[Prisma repository] -. implements .-> C
  D --> E[PrismaService]
  E --> F[(PostgreSQL)]
  G[Test repository or mock] -. implements .-> C
```

- Controllers MUST NOT implement business rules or query Prisma.
- Services MUST NOT depend on HTTP request/response objects or call Prisma directly.
- Repositories MUST NOT implement business policy or throw HTTP exceptions.
- Repository contracts MUST expose meaningful domain-specific operations, not a generic CRUD abstraction.
- Modules MUST export only dependencies required by consumers; avoid circular dependencies and cross-feature access to private repositories.
- Shared code MUST NOT hide feature-specific logic in generic utilities.
- Multi-repository atomic operations MUST use a transaction-aware abstraction; all writes in a transaction MUST share its connection/context. Do not expose raw Prisma clients to controllers or services merely to coordinate transactions.

### Repository injection example

Illustrative only; generated Prisma import locations depend on repository configuration.

```typescript
export interface IListingsRepository {
  findById(id: string): Promise<PropertyListing | null>;
}

export const LISTINGS_REPOSITORY = Symbol('LISTINGS_REPOSITORY');

@Injectable()
export class ListingsService {
  constructor(
    @Inject(LISTINGS_REPOSITORY)
    private readonly listings: IListingsRepository,
  ) {}
}

// ListingsModule providers:
[
  ListingsService,
  {
    provide: LISTINGS_REPOSITORY,
    useClass: ListingsRepository,
  },
];
```

Use a shared symbol token, not a newly created symbol per consumer. Unit tests override the token with a mock contract implementation.

## 7. Data boundaries

- Prisma-generated models MAY be used internally by services and repository contracts. The accepted trade-off is ORM type coupling, not direct ORM operation coupling.
- API DTOs MUST be independent of Prisma models; map explicit allowed fields before serialization.
- Sensitive columns MUST NOT be returned or logged; prefer narrow query projections where possible.
- Preserve decimal precision: monetary and area values use decimal strings in API contracts, not binary floating point.
- Use UUID v7 for ordinary primary keys, except approved composite keys; use snake_case database names, camelCase Prisma/API fields, and UTC timestamps.
- Version all database migrations, constraints and indexes; use transactions for atomic changes.

## 8. Cross-cutting conventions

Validation, error handling, response serialization, configuration and security MUST be centralized. Refer to BACKEND_FOUNDATION.md for normative contracts and acceptance criteria. Unit tests SHOULD be colocated; real-database integration and E2E tests belong under test/.

## 9. Explicit exclusions

No Redis, generic repository framework, event broker, microservices, full Clean Architecture rewrite, GraphQL or Kubernetes for the foundation. Feature implementation follows only after foundation verification.

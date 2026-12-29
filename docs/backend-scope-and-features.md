# Property Marketplace — Backend Scope and Features

**MVP baseline v1.0 | Repository: `property-marketplace-api`**

This specification supersedes earlier monorepo and frontend-plus-backend development drafts. It describes the approved product scope as implemented by the backend. Read it with [API specifications](api-specs.md) and [API development checklist](api-development-checklist.md). Product rules take precedence over endpoint or implementation details. Changes to approved scope require review.

## 1. Product objective

A free, worldwide property classifieds marketplace inspired by the KalaKalan Facebook group's listing use case. Anyone can discover properties for sale, rent or lease. Authenticated, email-verified users can publish listings and reveal the poster's designated contact details. Negotiation, viewing, agreements and payment occur outside the platform.

- No geographical membership requirement or property-location restriction.
- No platform fees, paid listings or subscriptions in the MVP.
- Separate frontend and backend repositories; backend development first. The API exclusively owns database access, business rules, validation and authorization.

## 2. Access rules

| Capability | Guest | Active user, unverified | Active user, verified | Active admin, verified |
|---|---|---|---|---|
| Browse/search published listings and public profiles | Yes | Yes | Yes | Yes |
| Manage own profile and sessions | No | Yes | Yes | Yes |
| Save/remove favorites | No | Yes | Yes | Yes |
| Create/manage own listings and photos | No | No | Yes | Yes |
| Reveal listing contact details / report listings | No | No | Yes | Yes |
| Manage categories, reports and other users' listings/accounts | No | No | No | Yes |

Guest is not a database role. Account roles are USER and ADMIN. Owner, agent and authorized representative are per-listing poster classifications, not roles. No public admin registration. Suspension/deactivation revokes sessions, hides the user's listings and blocks protected actions.

## 3. Feature modules

| ID | Module | MVP deliverables |
|---|---|---|
| F01 | Authentication | Email/password, Google OIDC sign-in, email verification/resend, password recovery, explicit identity linking, JWT access tokens, rotating refresh sessions, logout and session revocation. |
| F02 | Users | Own profile, optional avatar/phone, password change, deactivation; public profile with display name, avatar and active listings only. |
| F03 | Categories | Admin-managed property categories; stable codes and predefined attribute applicability. Seed house and lot, condominium, apartment, room, bedspace, vacant lot, commercial space, other. |
| F04 | Listings | Create drafts, edit, publish directly (no admin approval), unpublish, mark completed (sold/rented/leased), soft delete, list own properties; authorize every mutation by owner. |
| F05 | Media | 1–10 photos to publish, 5 MB maximum per original photo; JPEG/PNG/WebP, compressed WebP, longest side ≤1920 px, no upscaling, strip metadata; reorder/select cover/delete; R2 cleanup. Avatar ≤2 MB original, resized to 512×512. |
| F06 | Discovery | Public search, category/listing type/location/currency/price/room filters, sorting, page-based pagination, related listings, slug and stable ID for shareable pages. |
| F07 | Direct contact | Authenticated and verified users reveal consented phone/email/Messenger or WhatsApp link; no public contact fields; throttled endpoint, no caching. |
| F08 | Favorites | Save, remove, list saved properties; unique user/listing pair. |
| F09 | Reports and moderation | Verified users report listings; admins review/dismiss/resolve, remove/restore listings, suspend/unsuspend accounts; immutable moderation history. |
| F10 | Administration | Paginated user/listing/report/category management and basic counts (registered users, active listings, pending reports, suspended users). |
| F11 | Transactional email | Email verification, password recovery and necessary account/security email; no in-app notification center. |

## 4. Listing rules

### Information

- Required at publish: title, plain-text description, listing type (SALE, RENT, LEASE), active category, positive numeric price, currency, country, city/locality, poster classification, contact consent, at least one valid contact channel, 1–10 ready photos and exactly one cover.
- Pricing: ISO 4217 currency, negotiable flag, one-time for sale and relevant billing frequency for rent/lease (day/week/month/quarter/year). No "contact for price". Compare prices only within a selected currency and, when relevant, billing period; no exchange-rate conversion.
- Location: ISO country code plus flexible region/state/province, city and locality. Exact street address optional and private by default; no paid geocoding or global location catalog.
- Attributes: predefined nullable fields for floor/lot area (square meters), bedrooms, bathrooms, parking, furnishing and amenities; optional availability date for rent/lease. Validate applicability by category; no custom form builder.
- Contact information: per-listing values explicitly consented for disclosure, not automatically copied from account credentials. Public description must not be used to bypass contact protection; reject obvious embedded contact details and strip image metadata. Images/text may still contain contact information despite these safeguards.
- Category management: deactivate instead of deleting referenced categories; prevent new publication into inactive categories. Existing published listings remain visible until owner unpublishes or admin removes them.
- No fixed total listing count or automatic expiration in MVP; throttle posting to prevent spam.

### Lifecycle

| State | Visibility / transitions |
|---|---|
| DRAFT | Private, editable; publish when valid. |
| PUBLISHED | Public only if owner active; edit without breaking publish rules, unpublish, complete or delete. |
| UNPUBLISHED | Private; edit, republish or delete. |
| COMPLETED | Private; represents sold/rented/leased based on listing type; may be deleted. |
| REMOVED | Hidden by admin; owner cannot publish/edit to bypass moderation. Admin restoration returns to UNPUBLISHED. |
| DELETED | Soft-deleted; hidden and terminal for normal API. |

Publishing is immediate after valid submission, not a moderation queue. Draft creation alone is not publishing. Suspension/deactivation hides listings independently of listing state. Moderation and lifecycle operations must be transactional.

## 5. Backend technical stack

| Layer | Approved choice |
|---|---|
| Runtime / framework | Node.js, TypeScript, NestJS, Express |
| Package manager / structure | pnpm, independent repo, modular monolith |
| Database | PostgreSQL, Prisma ORM & Migrate; UUID v7 IDs; SQL indexes/constraints where required |
| API | REST, URI versioning /api/v1, Swagger/OpenAPI, class-validator/class-transformer |
| Auth | Passport, JWT, Argon2id, Google OAuth/OIDC; HttpOnly cookie sessions |
| Media | Sharp, AWS SDK v3 S3 client, Cloudflare R2 |
| Security / operations | Helmet, NestJS Throttler, ConfigModule, Pino, Terminus, Sentry |
| Testing | Jest, Supertest, real isolated PostgreSQL for integration/E2E |
| Infrastructure | Railway (API), Neon (database), R2 (images), Resend (email), Cloudflare DNS; independent web hosting on Vercel |
| Development | Docker/Docker Compose, GitHub/GitHub Projects/GitHub Actions, ESLint/Prettier, Husky/lint-staged, Postman, Codex |

No Redis, brokers, microservices, Elasticsearch, WebSockets, GraphQL or Kubernetes initially. PostgreSQL native search/indexes. Environment-based configuration, no hardcoded credentials. Development/local, staging and production environments; lightweight GitFlow, Conventional Commits, SDD + TDD.

## 6. Out of scope

Frontend implementation, in-app chat, online payments, viewing bookings, subscriptions, featured listings, identity/ownership verification, video uploads, maps, automatic currency conversion, AI recommendations, native applications and advanced analytics. Public web rendering/SEO is a frontend responsibility; API provides safe shareable data and stable IDs.

## 7. Backend release acceptance

All scoped endpoints are implemented, documented in generated OpenAPI and covered by tests. Guests cannot obtain contact fields; owners cannot modify other users' resources; inactive accounts/listings are hidden; valid listings publish without admin approval; media limits hold under concurrency; moderation is auditable; verification, reset and session rotation are secure; staging is deployable and monitored.

The API contract contains implementation defaults where earlier decisions did not specify exact limits or fields. Confirm those in Stage 0. Exact versions, quota/cost estimates (target ₱0–₱500/month), retention periods, session ceiling, provider credentials and operational throttles require verification before release. No frontend code or infrastructure provisioning is included in these documents.

# Property Marketplace — REST API Specifications

**MVP contract v1.0 | NestJS / PostgreSQL / Prisma**

Companion to [backend scope](backend-scope-and-features.md) and [development checklist](api-development-checklist.md). This is a human-readable target contract, not yet an executable OpenAPI schema. Generate and version the actual OpenAPI document from implemented NestJS DTOs; keep it aligned with this specification.

## 1. Contract conventions

- Base: `/api/v1`; JSON requests/responses unless explicitly multipart or redirect. UUID v7 identifiers; ISO 8601 UTC timestamps; ISO country/currency codes; decimal monetary and area values as strings (never binary float).
- Success: `{ "data": ... }` for single resources; collections: `{ "data": [...], "meta": { "page": 1, "limit": 20, "total": 42, "totalPages": 3 } }`. 204 has no body. 302 redirects have no JSON contract.
- Pagination: page ≥1, default limit 20, max 100, deterministic secondary ID sort. Default ordering newest first. Empty result returns [].
- Reject unknown writable fields, malformed IDs, invalid enum/format values and out-of-range input; PATCH modifies supplied fields only, explicit null clears optional fields. Validate merged state; clients cannot set owner IDs, roles, moderation or token fields.
- Access: P = public; U = authenticated active user; V = U + verified email; O = V + listing ownership; A = verified active admin; S = valid refresh session. A may perform U/V actions, but owner-only operations still require ownership.
- Private endpoints and auth responses: Cache-Control: no-store. Public endpoints project explicit DTO allowlists, never raw Prisma records. Reject unauthorized state changes even if the UI hides them.
- 201 created; 200 read/update; 202 accepted (generic email responses); 204 success without body. Endpoints below are relative to the base path.

## 2. Authentication and users

| Method | Path | Access | Input → result |
|---|---|---|---|
| POST | /auth/register | P | email, password, displayName → 202 generic registration response; verification email if eligible |
| POST | /auth/verify-email | P | token → 204 |
| POST | /auth/resend-verification | P | email → 202 |
| POST | /auth/login | P | email, password → 200 AuthResult + cookies |
| POST | /auth/refresh | S | refresh cookie → 200 AuthResult + rotated cookies |
| POST | /auth/logout | U/S | current session → 204, revoke and clear cookies |
| GET | /auth/sessions | U | → 200 Session[] (safe metadata) |
| DELETE | /auth/sessions/:id | U | own session → 204 revoke |
| POST | /auth/logout-all | U | → 204 revoke all sessions |
| POST | /auth/forgot-password | P | email → 202 |
| POST | /auth/reset-password | P | token, newPassword → 204 revoke existing sessions |
| GET | /auth/google | P | initiate OIDC → 302 |
| GET | /auth/google/callback | P | authorization code/state → 302 allowlisted frontend redirect; establish session |
| POST | /auth/google/link | U | recent reauthentication → 200 short-lived authorization URL for explicit linking |
| GET | /auth/google/link/callback | U | one-time bound state/code → 302 allowlisted redirect |
| GET | /auth/csrf | P | → 200 CSRF token; no-store |
| GET | /users/me | U | → 200 PrivateUser |
| PATCH | /users/me | U | displayName, phone → 200 PrivateUser |
| POST | /users/me/avatar | U | multipart file → 200 PrivateUser |
| DELETE | /users/me/avatar | U | → 204 |
| POST | /users/me/change-password | U | currentPassword, newPassword → 204 revoke sessions |
| POST | /users/me/deactivate | U | recent reauthentication/confirmation → 204 revoke sessions, hide listings |
| GET | /users/:id | P | → 200 PublicUser |
| GET | /users/:id/listings | P | pagination → 200 published listing summaries |

**DTOs:** Register email normalized/valid (max 254), displayName 1–100, password 12–128 chars; login errors generic. AuthResult = {user: PrivateUser, expiresIn: 900}; tokens are in cookies only, not JSON. PrivateUser = id, email, displayName, phone?, avatarUrl?, emailVerifiedAt?, role, status, createdAt. PublicUser = id, displayName, avatarUrl; active accounts only. Session = id, createdAt, lastUsedAt, expiresAt, isCurrent; no token hashes or secrets. Email changes not supported in MVP.

**Security rules:**
- Argon2id for local credentials; 15-minute access JWT, 7-day rotating refresh token, explicit absolute session ceiling (proposed 30 days). Store hashed opaque refresh tokens; rotate atomically and revoke token family on reuse. Coordinate concurrent refreshes in client; never silently accept reused tokens. Enforce active account and revocation on protected operations (including access JWTs).
- HttpOnly, Secure cookies (except controlled local HTTP development), host-only, appropriate SameSite; refresh cookie path scoped to auth routes that need it. CSRF token validation and trusted Origin checks for cookie-authenticated state changes, including login/refresh/logout, strict credentialed CORS for allowlisted web origins. No browser localStorage tokens.
- Verification token expires in 24h; reset token 15min. Hash stored tokens, consume once atomically, revoke old reset tokens; generic responses for enumeration-sensitive email operations. Rate-limit auth by IP/account as applicable.
- Google OIDC authorization code flow with PKCE, state and nonce; verify issuer, audience, expiry and verified email/subject. Only sign in to linked identities; when verified Google email collides with existing account, require explicit authenticated linking and recent reauth. Never silently merge. Validate redirect targets; never return credentials in URLs. Google verified email satisfies verification when creating an account. Password change only for local credentials.

## 3. Property categories

| Method | Path | Access | Input → result |
|---|---|---|---|
| GET | /categories | P | → 200 active Category[] |
| GET | /admin/categories | A | pagination, active filter → 200 Category[] |
| POST | /admin/categories | A | code, name, allowedAttributes → 201 Category |
| PATCH | /admin/categories/:id | A | name, isActive, allowedAttributes → 200 Category |

Category = id, immutable unique code, name, isActive, allowedAttributes[], createdAt. Attributes come from fixed backend vocabulary: FLOOR_AREA, LOT_AREA, BEDROOMS, BATHROOMS, PARKING_SPACES, FURNISHING, AMENITIES. No arbitrary JSON schema/form builder; no destructive deletion; reject changes that would invalidate existing published listing fields, or require a reviewed migration. Seed categories from scope.

## 4. Listings and media

| Method | Path | Access | Input → result |
|---|---|---|---|
| POST | /listings | V | partial ListingWrite → 201 OwnerListing (DRAFT) |
| GET | /users/me/listings | V | page, limit, status → 200 OwnerListing[] |
| GET | /users/me/listings/:id | O | → 200 OwnerListing (not DELETED) |
| PATCH | /listings/:id | O | partial ListingWrite → 200 OwnerListing |
| POST | /listings/:id/publish | O | → 200 PUBLISHED; immediately public |
| POST | /listings/:id/unpublish | O | → 200 UNPUBLISHED |
| POST | /listings/:id/complete | O | → 200 COMPLETED |
| DELETE | /listings/:id | O | → 204 soft delete |
| POST | /listings/:id/media | O | multipart file → 201 Media (ready) |
| PATCH | /listings/:id/media | O | orderedMediaIds, coverMediaId → 200 Media[] |
| DELETE | /listings/:id/media/:mediaId | O | → 204 |
| GET | /listings | P | DiscoveryQuery → 200 ListingSummary[] |
| GET | /listings/:id | P | → 200 PublicListing |
| GET | /listings/:id/related | P | page, limit → 200 ListingSummary[] |
| GET | /listings/:id/contact | V | → 200 Contact; no-store, throttled |

### ListingWrite

All fields may be absent on draft create; required at publish unless marked optional. Validate supplied values on every write. Additional technical limits below are implementation defaults for Stage 0 review.

| Field | Type / validation |
|---|---|
| title | string, 1–120 chars |
| description | plain text, 1–5000 chars; no HTML or obvious contact details |
| listingType | SALE, RENT, LEASE |
| categoryId | UUID, existing active category when publishing |
| price | positive decimal string; precision compatible with supported currency minor units |
| currency | valid ISO 4217 |
| negotiable | boolean; default false |
| billingPeriod | ONE_TIME for SALE; DAY, WEEK, MONTH, QUARTER, YEAR for RENT/LEASE |
| countryCode | ISO 3166-1 alpha-2 |
| region, locality, addressText | optional string ≤200 each; addressText private |
| city | non-empty string ≤120 (accept equivalent locality in areas without cities) |
| floorAreaSqm, lotAreaSqm | optional positive decimal string |
| bedrooms, bathrooms, parkingSpaces | optional nonnegative integers |
| furnishing | optional UNFURNISHED, SEMI_FURNISHED, FULLY_FURNISHED |
| amenities | optional array from predefined codes; no duplicates |
| availableFrom | optional ISO date (YYYY-MM-DD), RENT/LEASE only |
| posterType | OWNER, AGENT, AUTHORIZED_REPRESENTATIVE |
| contactPhone, contactEmail, contactUrl | optional individually; at least one required at publish; normalized phone, valid email, allowlisted HTTPS Messenger/WhatsApp URL only |
| contactConsent | boolean; true required at publish; backend records consent timestamp, reset consent on contact change unless reconfirmed |

Inapplicable fields must be absent/null; only applicable category attributes accepted. Suggested amenities: WIFI, AIR_CONDITIONING, PARKING, PET_FRIENDLY. Exact address omitted from public DTOs. Completion label derived from listingType. Owner cannot modify REMOVED/DELETED listings. Published edits and media deletion must preserve every publish invariant. Unpublish first if needed.

### Read DTOs

- ListingSummary: id, slug, title, listingType, category {id, code, name}, price, currency, negotiable, billingPeriod, public location {countryCode, region?, city, locality?}, cover {id, url}, publishedAt.
- PublicListing: ListingSummary + description, applicable property attributes, availableFrom?, posterType, poster {id, displayName, avatarUrl?}, media[] (public fields id, url, width, height, sortOrder, isCover).
- OwnerListing: public-safe fields where present + status, private address, own contact fields and consent, timestamps; incomplete draft fields nullable. Media = id, url (authorized delivery for non-public media), width, height, mimeType, sizeBytes, sortOrder, isCover. Never expose object storage credentials.
- Contact: {phone?, email?, url?}; at least one consented field. Only when listing is publicly visible and owner remains active.

### Media write rules

- One multipart file per request through NestJS; reject >5 MB, invalid signature/format, decompression bombs and excessive dimensions (set decode pixel cap); do not trust extension or declared MIME. Strip EXIF, rotate correctly, resize longest side ≤1920 px, compress to WebP. Avatars use analogous validation, 2 MB max and 512×512 output.
- Store objects in R2; database metadata only. Use generated keys and private bucket with short-lived read URLs for drafts/private assets; deliver published media via controlled URL issuance. Removed media may remain cached until TTL expires; keep private uploads inaccessible and configure expiry accordingly.
- Reserve/enforce maximum 10 per listing under concurrent writes; ensure exactly one cover for published listings, default first photo, complete order permutation and valid IDs. Clean failed/abandoned uploads and orphaned objects with retriable cleanup. Never expose uploaded original bytes. A listing is public only after all selected media is ready.

## 5. Discovery queries

| Query | Meaning |
|---|---|
| q | keyword title, description, general location; bounded length |
| listingType, categoryId | filter listing type/category |
| countryCode, region, city, locality | structured country + flexible text locality filters |
| currency, minPrice, maxPrice | decimal range; currency required when price filter applied |
| billingPeriod | filter payment frequency |
| bedrooms, bathrooms | exact count filters (applicable listings only) |
| sort | newest (default), oldest, priceAsc, priceDesc |
| page, limit | standard pagination |

Require selected currency for price sort; require billingPeriod when sorting/filtering across mixed rental frequencies (SALE defaults ONE_TIME). Reject min > max. Public discovery only PUBLISHED listings owned by active users; same rule for detail, related, profile listings and favorites. Related returns similar category/location, excluding self. Native PostgreSQL search, indexes and stable tie-breaking; no external search service. Slug is a display URL component; API resolves by immutable ID.

## 6. Favorites and reports

| Method | Path | Access | Input → result |
|---|---|---|---|
| GET | /users/me/favorites | U | pagination → 200 ListingSummary[] |
| PUT | /users/me/favorites/:listingId | U | public listing → 204 idempotent |
| DELETE | /users/me/favorites/:listingId | U | → 204 idempotent, even if hidden |
| POST | /listings/:id/reports | V | reason, description? → 201 ReportReceipt |

Report reasons: SCAM, MISLEADING, DUPLICATE, INAPPROPRIATE, UNAVAILABLE, OTHER. Description ≤1000; mandatory for OTHER; cannot report own listing. Only public listings may be reported. Prevent duplicate pending reports from same reporter/listing pair (409). ReportReceipt = id, listingId, status, createdAt. Hide reporter identity from posters. Favorite rows are unique; hide inaccessible listings from returned collection.

## 7. Admin API

| Method | Path | Access | Input → result |
|---|---|---|---|
| GET | /admin/dashboard | A | → 200 counts: totalUsers, activeListings, pendingReports, suspendedUsers |
| GET | /admin/users | A | page, limit, q, status → 200 AdminUser[] |
| GET | /admin/users/:id | A | → 200 AdminUser |
| POST | /admin/users/:id/suspend | A | reason → 200 AdminUser |
| POST | /admin/users/:id/unsuspend | A | reason → 200 AdminUser |
| GET | /admin/listings | A | page, limit, status, categoryId, userId → 200 AdminListing[] |
| GET | /admin/listings/:id | A | → 200 AdminListing |
| POST | /admin/listings/:id/remove | A | reason, reportId? → 200 AdminListing |
| POST | /admin/listings/:id/restore | A | reason → 200 UNPUBLISHED listing |
| GET | /admin/reports | A | page, limit, status, reason → 200 AdminReport[] |
| GET | /admin/reports/:id | A | → 200 AdminReport |
| PATCH | /admin/reports/:id | A | status (DISMISSED or RESOLVED), resolutionNote → 200 AdminReport |
| GET | /admin/moderation-actions | A | page, limit, targetUserId?, listingId? → 200 ModerationAction[] |

AdminUser = id, displayName, email, role, status, emailVerifiedAt, createdAt. AdminListing = listing fields, state, owner ID and moderation metadata; exclude secrets and private contacts by default. AdminReport = id, reporterId, listingId, reason, description?, status, reviewedById?, reviewedAt?, resolutionNote?, createdAt. ReportStatus = PENDING, DISMISSED, RESOLVED. ModerationAction = id, adminId, action, listingId?/targetUserId?/reportId?, reason, createdAt. Record category changes and report decisions as auditable admin actions too; scope audit target IDs accordingly.

Every moderation mutation and audit record share a transaction. Suspension revokes sessions and hides listings; unsuspend does not override removed/deleted listing state. Prevent self-suspension and ordinary moderation of admin accounts; admin provisioning is out-of-band. Resolve associated report only if provided and matching; do not silently dismiss unrelated reports. No raw password hashes/session tokens in admin output.

## 8. Data persistence (logical model)

Canonical backend data vocabulary; use UUID v7 primary keys unless composite, snake_case database names mapped to camelCase Prisma fields, timestamptz UTC, createdAt and updatedAt where mutable. Implement SQL constraints where Prisma cannot express them.

| Prisma model | Core fields / constraints |
|---|---|
| User | id, email unique normalized, displayName, phone?, avatarKey?, emailVerifiedAt?, role, status, deactivatedAt? |
| AuthIdentity | id, userId FK, provider LOCAL/GOOGLE, providerSubject, passwordHash?; unique(provider, providerSubject), unique(userId, provider) |
| RefreshSession | id, userId FK, familyId, tokenHash unique, lastUsedAt?, expiresAt, absoluteExpiresAt, revokedAt?; retain spent token hashes for reuse detection |
| VerificationToken | id, userId FK, purpose EMAIL_VERIFICATION/PASSWORD_RESET, tokenHash unique, expiresAt, consumedAt? |
| PropertyCategory | id, code unique, name, isActive, allowedAttributes[] |
| PropertyListing | id, userId FK, categoryId? FK, ListingWrite fields (draft may be nullable), slug, status, contactConsentAt?, publishedAt?, closedAt?, deletedAt? |
| PropertyMedia | id, listingId FK, storageKey unique, mimeType, sizeBytes, width, height, sortOrder, isCover; internal processing status if needed |
| Favorite | userId FK + listingId FK composite PK |
| Report | id, reporterId FK, listingId FK, reason, description?, status, reviewedById? FK, reviewedAt?, resolutionNote? |
| ModerationAction | id, adminId FK, typed action, target IDs (listing/user/category/report as applicable), reason, immutable timestamp |

Enums: UserRole USER/ADMIN; UserStatus ACTIVE/SUSPENDED/DEACTIVATED; AuthProvider LOCAL/GOOGLE; TokenPurpose as above; ListingType SALE/RENT/LEASE; BillingPeriod ONE_TIME/DAY/WEEK/MONTH/QUARTER/YEAR; PosterType OWNER/AGENT/AUTHORIZED_REPRESENTATIVE; ListingStatus DRAFT/PUBLISHED/UNPUBLISHED/COMPLETED/REMOVED/DELETED; Furnishing, ReportReason and ReportStatus as specified. Property category is a table, NOT an enum. ModerationActionType includes REMOVE_LISTING, RESTORE_LISTING, SUSPEND_USER, UNSUSPEND_USER, DISMISS_REPORT, RESOLVE_REPORT, CREATE_CATEGORY, UPDATE_CATEGORY.

- Monetary Decimal with scale covering supported ISO currencies (proposed Decimal(20,4), validate currency-specific fractional digits). Area Decimal; no floating point. Positive values and nonnegative counts checked at DB/application layers.
- Unique media ordering per listing and partial unique cover; enforce 1–10 ready photos on publication and ≤10 slots under concurrent uploads. One pending report per reporter/listing via partial unique index.
- Index public listing status/publishedAt/id, category/listingType, country/city, currency/billingPeriod/price, owner/status, report/status/date, token/user/expiry; full-text search index. Use migrations for referential checks and indexes.
- Retain reports/audit when soft-deleting. Define final data retention, account erasure/anonymization and object cleanup policy before launch; do not cascade away audit evidence.

## 9. Health, errors and nonfunctional rules

| Method | Path | Access | Result |
|---|---|---|---|
| GET | /health/live | P | 200 minimal liveness |
| GET | /health/ready | P | 200 ready or 503 not ready; no infrastructure details |

Standard error:
```json
{
  "code": "VALIDATION_ERROR",
  "message": "Invalid request",
  "details": [{ "field": "price", "code": "INVALID_DECIMAL" }],
  "requestId": "request-id"
}
```

| Status | Meaning / suggested codes |
|---|---|
| 400 | malformed request, VALIDATION_ERROR, INVALID_QUERY |
| 401 | AUTH_REQUIRED, INVALID_CREDENTIALS, INVALID_SESSION |
| 403 | EMAIL_NOT_VERIFIED, FORBIDDEN, ACCOUNT_INACTIVE |
| 404 | NOT_FOUND (also inaccessible resources to prevent enumeration) |
| 409 | INVALID_LISTING_STATE, PUBLISH_REQUIREMENTS_NOT_MET, MEDIA_LIMIT_REACHED, DUPLICATE_REPORT, ACCOUNT_LINK_REQUIRED |
| 413 | PAYLOAD_TOO_LARGE |
| 415 | UNSUPPORTED_MEDIA_TYPE |
| 429 | RATE_LIMITED; Retry-After when available |
| 500/503 | INTERNAL_ERROR / SERVICE_UNAVAILABLE; no stack or secret leakage |

Use structured, redacted request logs, correlation IDs, Helmet, strict CORS, CSRF, DTO whitelisting, request body and rate limits. Do not log credentials, tokens, private contacts or raw OAuth codes. Limit search/pagination and image resource usage. Config-driven per-endpoint rate limits, measured and tuned in staging; no distributed limiter assumed until scale requires it. Health checks expose only minimal status. Test authorization, visibility and transactional invariants with real PostgreSQL. OpenAPI must describe cookies, CSRF header, pagination, DTOs, examples, errors and multipart fields.

## 10. Implementation defaults to confirm

Endpoint names/shapes, exact field lengths, attribute/amenity vocabulary, billing-period filtering, session ceiling, cookie/origin configuration, critical request limits, media delivery/cleanup strategy, category changes policy and retention are detailed contract defaults, not separately approved product decisions. Review these at Stage 0; do not expand the MVP. Pin compatible dependency versions and verify hosting/product limits and operating cost before deployment.

# Property Marketplace API — Development Commands

Stack: NestJS, npm, Prisma, Jest. Run commands from the backend repository root.

> Commands assume standard NestJS scripts and a configured Prisma setup. Verify against `package.json`. This guide uses npm, the previously selected package manager.

## 1. NestJS CLI

| Command | Purpose |
|---|---|
| `npm exec nest g mo listings` | Generate module |
| `npm exec nest g co listings` | Generate controller |
| `npm exec nest g s listings` | Generate service |
| `npm exec nest g resource listings` | Generate CRUD resource |
| `npm exec nest g guard auth` | Generate guard |
| `npm exec nest g middleware logger` | Generate middleware |
| `npm exec nest g interceptor response` | Generate interceptor |
| `npm exec nest g filter exception` | Generate exception filter |
| `npm exec nest g pipe validation` | Generate validation pipe |
| `npm exec nest g class listings/dto/create-listing.dto` | Generate DTO class |

Flags: `--dry-run` previews changes; `--no-spec` skips test generation; `--flat` avoids an additional directory. Prefer retaining test files for TDD. Define Zod validation schemas manually where applicable.

## 2. Application

| Command | Purpose |
|---|---|
| `npm run start` | Start application |
| `npm run start:dev` | Development watch mode |
| `npm run start:debug` | Debug mode |
| `npm run build` | Compile application |
| `npm run start:prod` | Run compiled application |

## 3. Prisma ORM

| Command | Purpose |
|---|---|
| `npm exec prisma init` | Initialize Prisma |
| `npm exec prisma generate` | Generate Prisma Client |
| `npm exec prisma migrate dev --name init` | Create and apply development migration |
| `npm exec prisma migrate deploy` | Apply existing migrations |
| `npm exec prisma migrate status` | Check migration status |
| `npm exec prisma migrate reset` | Reset database (destructive; local only) |
| `npm exec prisma db push` | Sync schema without migration history |
| `npm exec prisma db pull` | Introspect existing database |
| `npm exec prisma db seed` | Run configured seed |
| `npm exec prisma studio` | Open database GUI |
| `npm exec prisma format` | Format schema |
| `npm exec prisma validate` | Validate schema |

Prefer `migrate dev` for tracked schema changes. Use `migrate deploy` in deployment environments. Never reset a shared or production database.

## 4. Testing (Jest)

| Command | Purpose |
|---|---|
| `npm run test` | Unit tests |
| `npm run test:watch` | Watch mode |
| `npm run test:cov` | Coverage report |
| `npm run test:e2e` | End-to-end tests |
| `npm run test:debug` | Debug tests |
| `npm run test listings` | Specific test suite |
| `npm run test --runInBand` | Sequential tests |

## 5. Code quality

| Command | Purpose |
|---|---|
| `npm run lint` | Lint code (may auto-fix) |
| `npm run format` | Format code |
| `npm exec tsc --noEmit` | Type-check |
| `npm audit` | Check vulnerabilities |
| `npm outdated` | Check outdated dependencies |

## 6. Package management

| Command | Purpose |
|---|---|
| `npm install` | Install dependencies |
| `npm install --frozen-lockfile` | Reproducible installation |
| `npm add zod` | Add runtime dependency |
| `npm add -D <package>` | Add development dependency |
| `npm remove <package>` | Remove dependency |
| `npm list --depth=0` | List direct dependencies |
| `npm run` | List available scripts |

## 7. Git

| Command | Purpose |
|---|---|
| `git switch -c feature/listings` | Create feature branch |
| `git switch develop` | Switch branch (if develop exists) |
| `git status` | Check working tree |
| `git diff` | Inspect changes |
| `git diff --staged` | Inspect staged changes |
| `git add .` | Stage changes after reviewing them |
| `git commit -m "feat: add listings"` | Commit changes |
| `git push -u origin HEAD` | Push current branch |
| `git fetch --prune` | Refresh remote references |
| `git pull --ff-only` | Pull without merge commits |

## 8. Daily development workflow (SDD + TDD)

1. Review user story and acceptance criteria.
2. Review API specifications.
3. Create feature branch.
4. Generate necessary NestJS components.
5. Write failing tests (Red).
6. Implement functionality (Green).
7. Refactor implementation.
8. Run tests, lint, and build.
9. Commit, push, and create PR.

## 9. Pre-PR checks

```bash
npm run lint
npm exec tsc --noEmit
npm run test
npm run test:e2e
npm run build
```

Review any changes made by lint or formatting before committing. Ensure the test database is isolated from production.

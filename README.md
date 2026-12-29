# Cannaflow Tooling

Shared public dev-tooling packages (`@cannaflow/*`) and org-wide Renovate preset for Cannaflow repositories.

This repository contains **generic engineering tooling only** (no product/domain logic, no internal URLs, and no credentials). Product-specific UI or business lint rules stay in each product repository.

## Packages

| Package                                                | Purpose                                                                                                                                     |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| [`@cannaflow/changelog`](./packages/changelog)         | Shared changelog fragment CLI (`cannaflow-changelog`) with pull request policy enforcement and release generation                           |
| [`@cannaflow/oxlint-config`](./packages/oxlint-config) | Shared `oxlint` presets (`base`, `react`, `nextjs`, `prisma`) and generic custom rules (`no-restricted-syntax`, `no-inline-transition-all`) |
| [`@cannaflow/oxfmt-config`](./packages/oxfmt-config)   | Shared `oxfmt` defaults and `defineConfig()` helper                                                                                         |
| [`@cannaflow/tsconfig`](./packages/tsconfig)           | Shared strict TypeScript presets (`base`, `node`, `react`, `nextjs`)                                                                        |

## Usage

### 1. `@cannaflow/oxlint-config`

```bash
pnpm add -D oxlint oxlint-tsgolint @cannaflow/oxlint-config
```

`.oxlintrc.json`:

```json
{
    "$schema": "./node_modules/oxlint/configuration_schema.json",
    "extends": [
        "./node_modules/@cannaflow/oxlint-config/base.json",
        "./node_modules/@cannaflow/oxlint-config/prisma.json"
    ]
}
```

Available presets:

- `base.json` — TypeScript, Unicorn, `simple-import-sort`, `unused-imports`, and generic JS plugin
- `react.json` — extends `base.json` with React, Hooks, JSX a11y, and `cannaflow/no-inline-transition-all`
- `nextjs.json` — extends `react.json` with Next.js rules
- `prisma.json` — opt-in Prisma `create`/`createMany` no-spread and `as any` guards

### 2. `@cannaflow/oxfmt-config`

```bash
pnpm add -D oxfmt @cannaflow/oxfmt-config
```

`oxfmt.config.mjs`:

```js
import {defineConfig} from '@cannaflow/oxfmt-config';

export default defineConfig({
    ignorePatterns: ['generated/**'],
});
```

Run with `oxfmt -c oxfmt.config.mjs --check .` / `oxfmt -c oxfmt.config.mjs --write .`.

### 3. `@cannaflow/tsconfig`

```bash
pnpm add -D typescript @cannaflow/tsconfig
```

`tsconfig.json`:

```json
{
    "extends": "@cannaflow/tsconfig/nextjs.json"
}
```

Available presets: `base.json`, `node.json`, `react.json`, `nextjs.json`.

### 4. `@cannaflow/changelog`

```bash
pnpm add -D @cannaflow/changelog
```

Add `cannaflow-changelog.json` to the repository root:

```json
{
    "areas": ["Webshop", "Admin", "Orders"],
    "changelogPath": "CHANGELOG.md",
    "fragmentsPath": "changelog.d",
    "skipLabel": "skip-changelog",
    "releaseLabel": "release"
}
```

Run `cannaflow-changelog add`, `cannaflow-changelog check`, or `cannaflow-changelog release`. See [`packages/changelog/README.md`](./packages/changelog/README.md) for full CLI options.

### 5. Shared Renovate preset

`renovate.json`:

```json
{
    "$schema": "https://docs.renovatebot.com/renovate-schema.json",
    "extends": ["github>cannaflow-de/tooling//renovate/default.json"]
}
```

Automatically opens bump PRs and enables platform auto-merge once CI passes for `@cannaflow/*` minor/patch releases and `cannaflow-de/github-actions` SHA updates.

## Publishing (npm Trusted Publishing / OIDC)

Merging a version bump under `packages/*` to `main` triggers [`.github/workflows/publish.yml`](./.github/workflows/publish.yml), which checks which package versions are new and publishes them via npm Trusted Publishing (`id-token: write`, `--provenance`, zero long-lived `NPM_TOKEN`).

### One-time bootstrap for a new package on npmjs.org

npm requires a package to exist before Trusted Publishing can be attached to it:

1. Publish `0.1.0` once locally after `npm login`:
    ```bash
    pnpm build
    pnpm --filter @cannaflow/changelog publish --access public --no-git-checks
    pnpm --filter @cannaflow/oxlint-config publish --access public --no-git-checks
    pnpm --filter @cannaflow/oxfmt-config publish --access public --no-git-checks
    pnpm --filter @cannaflow/tsconfig publish --access public --no-git-checks
    ```
2. On npmjs.org, open each package's **Settings → Trusted Publisher → GitHub Actions** (e.g. `https://www.npmjs.com/package/@cannaflow/changelog/access`) and configure:
    - Organization / user: `cannaflow-de`
    - Repository: `tooling`
    - Workflow filename: `publish.yml`
3. Every subsequent version bump merged to `main` publishes automatically via OIDC with provenance.

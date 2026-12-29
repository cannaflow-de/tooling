# @cannaflow/changelog

Shared changelog fragment tooling for Cannaflow repositories.

## Installation

```bash
pnpm add -D @cannaflow/changelog
```

## Configuration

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

## Commands

Create a fragment interactively:

```bash
cannaflow-changelog add
```

Fragments get memorable names such as `calm-green-otter.fixed.md`.

Create one non-interactively:

```bash
cannaflow-changelog add --type fixed --area Webshop \
  --summary "Keep the custom shop width stable with fewer products."
```

Validate fragments and, in GitHub Actions, enforce that a pull request has
either an added fragment or the configured opt-out label:

```bash
cannaflow-changelog check
```

Create the next patch release from the highest version in `CHANGELOG.md`:

```bash
cannaflow-changelog release
```

Use `--minor` or `--major` to override the default patch increment. Use
`--yes` for non-interactive release automation.

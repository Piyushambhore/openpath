# Microsoft Edge Add-ons Automated Release Setup (`Piyushambhore/openpath`)

Workflow: [edge-release.yml](file:///D:/openpath/.github/workflows/edge-release.yml)  
Product ID: `c8717063-e5a8-4ed3-be25-0357cc9e5560`  
API version: **Microsoft Edge Add-ons REST API v1.1** (`Authorization: ApiKey`, `X-ClientID`)  
Live baseline: `v0.2.3` (kept untouched)  
Cost constraint: **₹0 indefinitely** — public GitHub standard runners (`ubuntu-latest`) only; no paid add-ons, subscriptions, billing, cards, or paid services.

## Manual API Key Rotation Requirement

> **Action required by Piyush:** Manually **revoke and replace the existing Edge Add-ons API key** in Partner Center before enabling any automation. Never paste keys into chat, issues, commits, or public logs.

## Can an individual developer account enable the Edge Add-ons Publish API v1.1?

**Yes.** Unlike the Windows Store MSIX submission API (which requires a linked Microsoft Entra ID tenant), the **Microsoft Edge Add-ons Publish API v1.1** is available directly inside **Partner Center → Microsoft Edge → Publish API** for individual developer accounts using an API key and Client ID.

## Environment & Variable Scope (Important)

The GitHub Actions Environment **`edge-addons-production`** already exists and is restricted to **`v*` tags** with **no secrets or variables** (live publishing is **OFF**).

GitHub Actions variable scoping rules enforced by `edge-release.yml`:
- **Job-level `if:` expressions read REPOSITORY variables only** (`vars.EDGE_PUBLISH_ENABLED`), not environment-scoped variables.
- **Inside the `publish-edge` job**, environment-scoped variables override repository variables, and `scripts/edge-publish.mjs` re-checks `EDGE_PUBLISH_ENABLED === 'true'` before any network request.
- Therefore, **live publishing stays OFF unless BOTH the repository gate AND the `edge-addons-production` environment gate allow it**.
- **`workflow_dispatch` is dry-run ONLY** and can never trigger a live Edge submission from any branch.
- **All secrets live strictly inside `edge-addons-production`** (never repository-level secrets).

## Exact Secret Names (inside `edge-addons-production` only)

| Secret name | Where to get it |
|---|---|
| `EDGE_CLIENT_ID` | Partner Center → Edge Add-ons → **Publish API** → Client ID |
| `EDGE_API_KEY` | Partner Center → Edge Add-ons → **Publish API** → newly rotated API Key (v1.1) |

## Opt-In Variables (all disabled / unset by default)

| Variable | Recommended scope | Default | Purpose |
|---|---|---|---|
| `EDGE_PUBLISH_ENABLED` | Repo (gate) & `edge-addons-production` | unset / `false` | Must be `'true'` to allow `publish-edge` to run. |
| `EDGE_LAST_PUBLISHED_VERSION` | Repo & `edge-addons-production` | `0.2.3` | Floor version; tags `<=` this version never publish. Update after each live release. |
| `EDGE_COMMIT_SUBMISSION` | `edge-addons-production` | `false` | Uploads as a **draft package only** until explicitly set to `'true'`. |

## Security Controls Built Into `edge-release.yml`

- **₹0 cost:** `ubuntu-latest` standard public runners only.
- **No script injection:** `github.ref_name`, `github.ref`, `github.event_name`, and `vars.*` are passed exclusively via `env:` and never interpolated directly inside `run:` shell scripts.
- **Strict anchored semver:** tags must match `^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$` (no leading zeros, suffixes, whitespace, or shell characters), match `package.json` and `manifest.json`, and be strictly greater than `EDGE_LAST_PUBLISHED_VERSION`.
- **Ancestry check:** tag commit must be reachable from `origin/main` (no untrusted branch tags).
- **Concurrency:** single `edge-c8717063-e5a8-4ed3-be25-0357cc9e5560` group with `cancel-in-progress: false`.
- **Pinned actions & minimal permissions:** all actions pinned to 40-char commit SHAs; top-level `permissions: contents: read`.
- **No automatic Cloudflare deployment** and **no credential echo**.

## What Still Requires Piyush's Approval

- Manually revoking and replacing the existing Edge Add-ons API key in Partner Center.
- Keeping required reviewers enabled on `edge-addons-production`.
- Adding `EDGE_CLIENT_ID` and the new `EDGE_API_KEY` solely to `edge-addons-production`.
- Explicitly turning on `EDGE_PUBLISH_ENABLED=true` when ready for future tags (`> 0.2.3`) from `main`.
- Approving each future release tag `vX.Y.Z` before it publishes.

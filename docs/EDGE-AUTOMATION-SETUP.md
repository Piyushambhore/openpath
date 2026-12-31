# Microsoft Edge Add-ons Automated Release Setup (`Piyushambhore/openpath`)

Workflow: [edge-release.yml](file:///D:/openpath/.github/workflows/edge-release.yml)  
Product ID: `c8717063-e5a8-4ed3-be25-0357cc9e5560`  
API version: **Microsoft Edge Add-ons REST API v1.1** (`Authorization: ApiKey`, `X-ClientID`)  
Live baseline: `v0.2.3` (kept untouched)

## Can an individual developer account enable the Edge Add-ons Publish API v1.1?

**Yes.** Unlike the Windows Store MSIX submission API (which requires a linked Microsoft Entra ID tenant), the **Microsoft Edge Add-ons Publish API v1.1** is available directly inside **Partner Center → Microsoft Edge → Publish API** for individual developer accounts using an API key and Client ID.

## Required GitHub Actions Environment

1. Create a GitHub Environment named **`edge-addons-production`** in **Settings → Environments**.
2. Enable **Required reviewers** (add Piyush) so every live Edge submission requires explicit approval.
3. Restrict deployment branches/tags to protected release tags (`v*`) if desired.

## Exact Secret Names (inside `edge-addons-production` only)

| Secret name | Where to get it |
|---|---|
| `EDGE_CLIENT_ID` | Partner Center → Edge Add-ons → **Publish API** → Client ID |
| `EDGE_API_KEY` | Partner Center → Edge Add-ons → **Publish API** → API Key (v1.1) |

## Exact Partner Center Permissions

- Opt into **Publish API** (v1.1 API key experience) on the **Microsoft Edge Add-ons** dashboard in Partner Center. Only the extension owner account can generate/revoke keys; no Azure/Entra Global Admin role is required.

## Opt-In Variables (disabled by default)

| Variable | Default | Purpose |
|---|---|---|
| `EDGE_PUBLISH_ENABLED` | unset / `false` | Must be `'true'` to allow the isolated `publish-edge` job to run. |
| `EDGE_LAST_PUBLISHED_VERSION` | `0.2.3` | Floor version; tags `<=` this version never publish. Update after each live release. |
| `EDGE_COMMIT_SUBMISSION` | `false` | Uploads as a **draft package only** until explicitly set to `'true'`. |

## What Still Requires Piyush's Approval

- Enabling **Publish API** v1.1 in Partner Center and generating a Client ID + API Key.
- Creating the `edge-addons-production` Environment and adding `EDGE_CLIENT_ID` + `EDGE_API_KEY`.
- Setting `EDGE_PUBLISH_ENABLED=true` (and optionally `EDGE_COMMIT_SUBMISSION=true` after verifying a draft upload).
- Approving each future semantic release tag `vX.Y.Z` (`> 0.2.3`) created from `main`.

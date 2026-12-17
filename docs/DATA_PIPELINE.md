# Repository data pipeline

## Run locally

From the project root, run `node scripts/fetch-repos.mjs` with Node.js 22 or later.
Set `GITHUB_TOKEN` in your environment for authenticated requests and a higher rate limit.
The script fetches public, non-fork repositories for `A-Santhosh-Hub` and their language byte counts.
It sorts the snapshot by creation date and uses that date for `pushedAt` if GitHub has no push date.
An API error leaves the existing `public/data/repos.json` intact and exits with an error.

## GitHub Actions

Once the workflow is on the default branch, it runs every six hours at minute 17 UTC, on manual dispatch, and on pushes to `main`.
It uses the built-in `GITHUB_TOKEN` and commits and pushes only `public/data/repos.json` to `main` when the file changes.
Automated pushes using this token do not trigger the Pages deployment workflow.

## Site usage

Vite serves the snapshot at `data/repos.json` under the configured base URL.
At startup, `loadRepos()` reads the file into `ctx.repos` using the `Repo` contract in `src/data/types.ts`.

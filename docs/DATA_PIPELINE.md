# Repository data pipeline

## Run locally

From the project root, run `node scripts/fetch-repos.mjs` with Node.js 22 or later.
Set `GITHUB_TOKEN` in your environment for authenticated requests and a higher rate limit.
The script fetches public, non-fork repositories for `A-Santhosh-Hub` and their language byte counts.
It sorts the snapshot by creation date and uses that date for `pushedAt` if GitHub has no push date.
An API error leaves the existing `public/data/repos.json` intact and exits with an error.

## GitHub Actions

The Pages workflow runs on pushes to `main`, on manual dispatch, and every six hours on the default branch.
Each deployment attempts to refresh `public/data/repos.json` before building. The fetch step uses the built-in `GITHUB_TOKEN` to read public repository data.
If the fetch fails, the build and deployment continue with the committed `public/data/repos.json` as the fallback.
GitHub disables scheduled workflows in public repositories after 60 days without repository activity. [GitHub Actions schedule documentation](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)

## Site usage

Vite serves the snapshot at `data/repos.json` under the configured base URL.
At startup, `loadRepos()` reads the file into `ctx.repos` using the `Repo` contract in `src/data/types.ts`.

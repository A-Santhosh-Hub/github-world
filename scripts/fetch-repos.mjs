import { randomUUID } from 'node:crypto';
import { rename, rm, writeFile } from 'node:fs/promises';

const username = 'A-Santhosh-Hub';
const apiOrigin = 'https://api.github.com';
const output = new URL('../public/data/repos.json', import.meta.url);
const headers = {
  Accept: 'application/vnd.github+json',
  'User-Agent': 'GitHub-World-data-pipeline',
};

if (process.env.GITHUB_TOKEN) {
  headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
}

async function getGitHubJson(url) {
  if (new URL(url).origin !== apiOrigin) {
    throw new Error(`Unexpected GitHub API URL: ${url}`);
  }

  let response;
  try {
    response = await fetch(url, { headers, signal: AbortSignal.timeout(30_000) });
  } catch (error) {
    throw new Error(`Could not reach ${url}: ${error.cause?.message ?? error.message}`);
  }

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const detail = body?.message || response.statusText || 'Request failed';
    const rateLimited = response.status === 429 || (response.status === 403 && (
      response.headers.get('x-ratelimit-remaining') === '0' || /rate limit/i.test(detail)
    ));
    const failure = rateLimited ? 'GitHub API rate limit' : 'GitHub API error';
    throw new Error(`${failure} (HTTP ${response.status}) at ${url}: ${detail}`);
  }

  const data = await response.json().catch(() => {
    throw new Error(`Could not read GitHub API JSON from ${url}`);
  });
  return { data, link: response.headers.get('link') };
}

async function fetchRepos() {
  const repos = [];
  let next = `${apiOrigin}/users/${username}/repos?type=owner&sort=created&direction=asc&per_page=100`;

  while (next) {
    const { data: page, link } = await getGitHubJson(next);
    if (!Array.isArray(page)) {
      throw new Error(`Expected a repository list from ${next}`);
    }

    for (const repo of page) {
      if (repo.private || repo.fork) continue;

      const { data: languages } = await getGitHubJson(repo.languages_url);
      if (!languages || typeof languages !== 'object' || Array.isArray(languages)) {
        throw new Error(`Expected language byte counts for ${repo.name}`);
      }

      repos.push({
        id: repo.id,
        name: repo.name,
        description: repo.description ?? null,
        languages: Object.entries(languages).map(([name, bytes]) => ({ name, bytes })),
        stars: repo.stargazers_count,
        createdAt: repo.created_at,
        pushedAt: repo.pushed_at ?? repo.created_at,
        homepage: repo.homepage || null,
        htmlUrl: repo.html_url,
      });
    }

    next = link?.match(/<([^>]+)>;\s*rel="next"/)?.[1];
  }

  return repos.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id - b.id);
}

async function writeSnapshot(repos) {
  const temporary = new URL(`repos.${randomUUID()}.tmp`, output);
  try {
    await writeFile(temporary, `${JSON.stringify(repos, null, 2)}\n`, 'utf8');
    await rename(temporary, output);
  } finally {
    await rm(temporary, { force: true });
  }
}

try {
  const repos = await fetchRepos();
  await writeSnapshot(repos);
  console.log(`Wrote ${repos.length} repositories to public/data/repos.json`);
} catch (error) {
  console.error(`Could not refresh public/data/repos.json: ${error.message}`);
  process.exitCode = 1;
}

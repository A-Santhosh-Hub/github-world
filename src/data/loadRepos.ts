import type { Repo } from './types';

/** Fetches /data/repos.json (respects the Vite base path for GitHub Pages). */
export async function loadRepos(): Promise<Repo[]> {
  const url = `${import.meta.env.BASE_URL}data/repos.json`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to load ${url}: ${res.status}`);
  return (await res.json()) as Repo[];
}

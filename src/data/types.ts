/** Data contract. Mirrors public/data/repos.json. Do not change without saying so. */
export interface LanguageUsage {
  name: string;
  bytes: number;
}

export interface Repo {
  id: number;
  name: string;
  description: string | null;
  languages: LanguageUsage[];
  stars: number;
  /** ISO 8601 */
  createdAt: string;
  /** ISO 8601 */
  pushedAt: string;
  homepage: string | null;
  htmlUrl: string;
}

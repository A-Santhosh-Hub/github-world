import { defineConfig } from 'vite';

// BASE_PATH is set by the GitHub Pages workflow (e.g. "/github-world/").
// Locally it defaults to "/".
export default defineConfig({
  base: process.env.BASE_PATH ?? '/',
});

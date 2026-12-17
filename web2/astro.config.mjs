import { defineConfig } from 'astro/config';

// Static site: one page, one inlined stylesheet and script, relative chart URLs.
export default defineConfig({
  output: 'static',
  build: { inlineStylesheets: 'always' },
  server: { port: 4322 },
});

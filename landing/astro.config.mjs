import { defineConfig } from 'astro/config';

// When the page has an address, add it here as `site`: the links for search and sharing are made from it.
export default defineConfig({
  devToolbar: { enabled: false },
  build: { inlineStylesheets: 'always' },
});

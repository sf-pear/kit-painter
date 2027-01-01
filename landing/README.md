# Kit Painter's landing page

One Astro page, on the `landing-page` branch only: it isn't part of the app on `main`.

- `npm install`, then `npm run dev`: http://localhost:4330
- If `sharp` fails to install because the system has libvips: `SHARP_IGNORE_GLOBAL_LIBVIPS=1 npm install`.
- `src/pages/index.astro` is the page; `src/config/kit-painter.ts` holds what it links to.
- `node scripts/kit-painter-demo.mjs` makes the characters again from the sample kit. Run `npm install` in the folder above first.

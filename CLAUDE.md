# pandex-docs

Documentation of Pandex at docs.pandex.io, built with Astro Starlight. The API reference is generated at build time from `https://api.pandex.io/openapi.json` (starlight-openapi).

## Layout
- `src/content/docs/` the pages
- `astro.config.mjs` site config and menu
- `public/` static files

## Run
```
npm install
npm run dev | build | preview
```

## Deploy
`.github/workflows/pages.yml` builds and publishes to GitHub Pages on every push to `main`, daily at 02:30 UTC, and on manual dispatch.

## Secrets
None in this repo.

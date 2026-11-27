# Pandex Docs

The documentation of [Pandex](https://www.pandex.io), at [docs.pandex.io](https://docs.pandex.io): official legislation and court decisions for AI agents, over MCP and a REST API.

Built with [Starlight](https://starlight.astro.build). The API reference is made at build time from the API's own description, [`api.pandex.io/openapi.json`](https://api.pandex.io/openapi.json). Every push to `main`, and a build once a day, is published by GitHub Pages.

## Run it locally

```bash
npm install
npm run dev
```

## Change it

The pages are in `src/content/docs`; the menu is in `astro.config.mjs`. Corrections and questions are welcome as issues or pull requests.

The MCP server and its Claude plugin: [pandex-io/pandex-mcp](https://github.com/pandex-io/pandex-mcp).

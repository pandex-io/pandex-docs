# Pandex Docs

The documentation of [Pandex](https://www.pandex.io), served at [docs.pandex.io](https://docs.pandex.io): official legislation and court decisions for AI agents, over MCP and a REST API.

Built with [Mintlify](https://mintlify.com). The API reference is made from the API's own description, [`api.pandex.io/openapi.json`](https://api.pandex.io/openapi.json).

## Run it locally

```bash
npm i -g mint
mint dev
```

## Change it

Edit the `.mdx` pages; the menu is in `docs.json`. A push to `main` is published. Corrections and questions are welcome as issues or pull requests.

The MCP server and its Claude plugin: [pandex-io/pandex-mcp](https://github.com/pandex-io/pandex-mcp).

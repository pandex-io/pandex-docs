// @ts-check
import { defineConfig } from "astro/config";
import starlight from "@astrojs/starlight";
import starlightOpenAPI from "starlight-openapi";

// The docs of Pandex, built to static files and published by GitHub Pages at docs.pandex.io. The API reference is
// made at build time from the API's own description.
export default defineConfig({
  site: "https://docs.pandex.io",
  integrations: [
    starlight({
      title: "Pandex",
      description: "Official legislation and court decisions for AI agents, over MCP and a REST API.",
      logo: { src: "./src/assets/mark.svg" },
      favicon: "/favicon.svg",
      customCss: ["./src/styles/pandex.css"],
      social: [{ icon: "github", label: "GitHub", href: "https://github.com/pandex-io" }],
      editLink: { baseUrl: "https://github.com/pandex-io/pandex-docs/edit/main/" },
      lastUpdated: true,
      plugins: [
        starlightOpenAPI([{ base: "api", schema: "https://api.pandex.io/openapi.json", sidebar: { label: "Endpoints" } }]),
      ],
      sidebar: [
        { label: "Get started", items: ["index", "quickstart", "authentication"] },
        { label: "MCP server", items: ["mcp/connect", "mcp/tools"] },
        { label: "Concepts", items: ["concepts/ids", "concepts/answers"] },
        { label: "Guides", items: ["guides/point-in-time", "guides/leading-decisions", "guides/changes"] },
        { label: "Tutorials", items: [{ autogenerate: { directory: "tutorials" } }] },
        { label: "Sources", collapsed: true, items: [{ autogenerate: { directory: "sources" } }] },
        {
          label: "API reference",
          items: [
            "api-reference/introduction",
            "api-reference/errors",
            { label: "POST /v1/search", link: "/api/operations/search/" },
            { label: "POST /v1/document", link: "/api/operations/get_document/" },
            { label: "POST /v1/outline", link: "/api/operations/get_outline/" },
            { label: "POST /v1/citations", link: "/api/operations/get_citations/" },
            { label: "POST /v1/changes", link: "/api/operations/get_changes/" },
            { label: "GET /v1/sources", link: "/api/operations/list_sources/" },
          ],
        },
        { label: "Coverage", link: "https://www.pandex.io/coverage", attrs: { target: "_blank" } },
        { label: "Get a free key", link: "https://www.pandex.io/key", attrs: { target: "_blank" } },
      ],
    }),
  ],
});

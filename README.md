# MCP Playground

A live [Model Context Protocol](https://modelcontextprotocol.io) server with DevOps and AI engineering tools, and a page to run them in the browser. Made for [mcp.harshhaareddy.com](https://mcp.harshhaareddy.com).

## Tools

| Tool | What it does |
| --- | --- |
| `check_kubernetes_yaml` | Finds broken selectors, removed APIs, missing limits and probes, and unsafe settings |
| `review_dockerfile` | Finds security, caching and image-size problems |
| `explain_cron` | Puts a schedule into plain English and lists the next five runs |
| `calculate_subnet` | Breaks down an IPv4 CIDR block, including usable AWS addresses |
| `estimate_token_cost` | Works out the cost of an LLM workload from prices you supply |
| `search_projects` | Searches Harshhaa's open-source projects |

Every tool is read-only and contacts no other system.

## Run it

```sh
npm install
npm run dev
```

The page is at `http://localhost:3000` and the MCP endpoint at `http://localhost:3000/mcp`.

```sh
npm run typecheck
npm run lint
npm test
npm run build
```

## Add a tool

1. Create a file in `src/tools` that exports `defineTool({ ... })`.
2. Give each input field a `title`, and an `examples` entry to fill in the form.
3. Add it to the list in `src/tools/index.ts`.

The page builds its form from the tool's input schema, so it needs no changes. An icon can be set in `src/components/playground.tsx`.

## Rate limit

Each visitor gets 60 requests a minute. The count is kept in memory on each server instance, so treat it as a courtesy limit. For a hard limit on Vercel, add a firewall rule for `/mcp`.

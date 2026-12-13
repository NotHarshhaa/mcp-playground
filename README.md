# MCP Playground

A live [Model Context Protocol](https://modelcontextprotocol.io) server with DevOps and AI engineering tools, and a page to run them in the browser. Made for [mcp.harshhaareddy.com](https://mcp.harshhaareddy.com).

## Tools

| Tool | What it does |
| --- | --- |
| `check_kubernetes_yaml` | Finds broken selectors, removed APIs, missing limits and probes, and unsafe settings |
| `review_dockerfile` | Finds security, caching and image-size problems |
| `review_github_workflow` | Finds script injection, unsafe triggers, unpinned actions and loose permissions |
| `review_mcp_tool` | Finds weak descriptions, broken schemas and wrong safety hints in MCP tool definitions |
| `explain_cron` | Puts a schedule into plain English and lists the next five runs |
| `calculate_error_budget` | Turns an SLO into allowed downtime, failed requests and alert thresholds |
| `plan_subnets` | Splits a VPC into equal subnets by tier and availability zone |
| `calculate_subnet` | Breaks down an IPv4 CIDR block, including usable AWS addresses |
| `estimate_token_cost` | Works out the cost of an LLM workload from prices you supply |
| `search_projects` | Searches Harshhaa's open-source projects |

Every tool is read-only and contacts no other system.

## The page

- Run any tool with its example or your own input, and read the raw protocol messages.
- Copy a link that opens a tool with its input filled in, or copy the call as a `curl` command.
- Connect to any other MCP server that uses Streamable HTTP, needs no sign-in and allows calls from web pages. The browser talks to it directly.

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
2. Give each input field a `title`, a `description`, and an `examples` entry to fill in the form.
3. Add it to the list in `src/tools/index.ts`.

The page builds its form from the tool's input schema, so it needs no changes. An icon can be set in `src/components/workbench.tsx`.

## Rate limit

Each visitor gets 60 requests a minute. The count is kept in memory on each server instance, so treat it as a courtesy limit. For a hard limit on Vercel, add a firewall rule for `/mcp`.

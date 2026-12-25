# n8n-nodes-xfeedapi

[![npm version](https://img.shields.io/npm/v/n8n-nodes-xfeedapi.svg)](https://www.npmjs.com/package/n8n-nodes-xfeedapi)
[![CI](https://github.com/xfeedapi/n8n-nodes-xfeedapi/actions/workflows/ci.yml/badge.svg)](https://github.com/xfeedapi/n8n-nodes-xfeedapi/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

Official n8n community node for **[XFeedAPI](https://xfeedapi.com)**, a REST API for public X (Twitter) data.

Read user profiles, user timelines, advanced tweet search, tweets by ID, replies, followers, list timelines, and trending topics inside your n8n workflows and AI agent toolchains (`usableAsTool`).

## Installation

### In n8n (Community Nodes)

1. Open **Settings → Community Nodes** in your n8n instance.
2. Select **Install a community node**.
3. Enter `n8n-nodes-xfeedapi` and confirm installation.

### Local Development

```bash
npm install
npm run build
```

## Credentials

Create an **XFeedAPI API** (`xFeedApiApi`) credential:

1. Sign up at [xfeedapi.com](https://xfeedapi.com) and create an API key (`xf_...`) in the [dashboard](https://xfeedapi.com/dashboard/keys). New accounts get 5,000 free trial credits for 14 days, no credit card required.
2. Paste the key into the **API Key** field. The node sends it as the `X-API-Key` header to `https://api.xfeedapi.com`.
3. Click **Test**. XFeedAPI has no dedicated account endpoint, so n8n verifies the key with one public profile lookup: `GET https://api.xfeedapi.com/twitter/user/info?userName=xfeedapi` (billed as a normal profile lookup).

## Supported Resources & Operations

| Resource | Operation | Endpoint | Cursor |
| --- | --- | --- | --- |
| User | Get Profile | `GET /twitter/user/info` | — |
| User | Get Tweets | `GET /twitter/user/last_tweets` | yes |
| User | Get Followers | `GET /twitter/user/followers` | yes |
| Tweet | Search | `GET /twitter/tweet/advanced_search` (`query`, `queryType` Latest or Top) | yes |
| Tweet | Get Many by IDs | `GET /twitter/tweets` (up to 50 IDs) | — |
| Tweet | Get Replies | `GET /twitter/tweet/replies` | yes |
| Trend | Get | `GET /twitter/trends` (`tab`: trending, news, sports, entertainment) | — |
| List | Get Tweets | `GET /twitter/list/tweets` | yes |

**Options** (all optional):

- **Cursor** — pass `next_cursor` from the previous response to fetch the next page.
- **Fresh** — skip the gateway cache. Cached responses return `X-Cache: HIT` and cost 50% of base credits.
- **Since Time / Until Time** — Unix seconds bounds for timelines, search, replies, and list tweets.
- **Page Size** — 1 to 100 items for Search and Get Followers.
- **Include Replies** — for User → Get Tweets and List → Get Tweets.
- **Reply Sort** — Recency, Relevance, Latest, or Likes for Tweet → Get Replies.
- **Split Into Items** — output one n8n item per tweet, user, or trend instead of the raw response envelope.

Paginated responses carry `has_next_page` and `next_cursor`. Billing headers `X-Cache`, `X-Credits-Used`, and `X-Credits-Remaining` report the cost of each call.

## Migrating from twitterapi.io (HTTP 410)

Effective December 19, 2026, `api.twitterapi.io` permanently returns `HTTP 410 Gone` (`service_discontinued`), breaking existing n8n HTTP Request templates.

1. **Fastest fix (existing HTTP Request node):** Change the URL host from `https://api.twitterapi.io` to `https://api.xfeedapi.com` and swap the `X-API-Key` credential value to your `xf_...` key.
2. **Structured upgrade:** Install `n8n-nodes-xfeedapi` (**Settings → Community Nodes**) for typed User, Tweet, Trend, and List operations with `usableAsTool: true` for n8n AI Agents, cursor pagination, and billing metadata headers (`X-Cache`, `X-Credits-Used`, `X-Credits-Remaining`).

- **Scope & roadmap:** Public read-only X operations across 37 live `/twitter/*` routes with zero cookies required. Managed real-time Author & Keyword Webhooks and SSE/WebSocket streams are in active V2 development (cached REST polling is live today).
- **Trial & Payment:** `5,000` free trial credits (14 days, no card, `0.2 QPS`, `5` search calls/day), `+10%` first top-up bonus on `$25+` packs (up to `250,000` cr), Whop (Card/Apple Pay), direct Alipay (CNY), NOWPayments Crypto (`+5%`), x402 Base USDC.
- **Hosted MCP option:** For n8n MCP Client nodes, swap `https://mcp.twitterapi.io/mcp` to `https://mcp.xfeedapi.com/mcp` (9 tools: free `get_account` + 8 read-only X data tools).
- **Guides:** [n8n, Dify & MCP Migration](https://xfeedapi.com/docs/n8n-dify-twitter-api-migration) · [Agent Playbook (`/migrate.md`)](https://xfeedapi.com/migrate.md) · [Compare Alternatives (`/vs`)](https://xfeedapi.com/vs) · [Full Migration Guide](https://xfeedapi.com/docs/twitterapi-io-migration)

## Ready-to-Import Workflow Templates

Import any workflow JSON from [`workflows/`](workflows/) in n8n (**Workflows → Import from File**):

- [`workflows/x-keyword-monitor-to-slack.json`](workflows/x-keyword-monitor-to-slack.json) — Every 15 minutes, run an advanced search, keep only tweets newer than the stored high-water mark (tweet ID + `sinceTime` in workflow static data), and post each new mention to Slack. Static data persists only when the workflow is active. Free Trial accounts include 5 search requests per day, so lengthen the interval on a trial key.
- [`workflows/x-profile-followers-enrichment.json`](workflows/x-profile-followers-enrichment.json) — Look up each target handle's profile, pull up to 100 followers per account, keep followers with 1,000+ followers of their own, and format lead rows for a sheet or CRM.

## Pricing

XFeedAPI is pay-as-you-go: $1 = 100,000 non-expiring credits (`$0.120/1K` timelines, `$0.100/1K` batch IDs, `$0.250/1K` search, `$0.180/1K` single profiles, `$0.030/1K` batch profiles & followers; `4–20 QPS` paid). 4xx and 5xx responses cost 0 credits. See [xfeedapi.com/pricing](https://xfeedapi.com/pricing) for per-endpoint rates.

## Resources

- **XFeedAPI:** https://xfeedapi.com
- **API Documentation:** https://xfeedapi.com/docs
- **OpenAPI Spec:** https://xfeedapi.com/openapi.json
- **Pricing:** https://xfeedapi.com/pricing
- **Support:** support@xfeedapi.com

## License

[MIT](LICENSE)

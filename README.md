# ShipCheck: know if your release is ready before you ship it

ShipCheck is an Atlassian Forge app that turns live Jira and Confluence context into a **release readiness score
(0 to 100) and a Go / Go with risks / No-go verdict**, with the reason behind every point.

It shows up in three places, and all three use the same scoring engine:

| Where | What you get |
|---|---|
| **Jira project page** (`jira:projectPage`) | Score, verdict, top risks, all checks with linked work items, a readiness trend chart, a release notes draft, and a one-click Confluence go/no-go page |
| **Rovo agent "Release Captain"** (`rovo:agent` + 5 `action`s) | Ask "Is 2.4.0 ready?", "What is blocking the release?", "Draft release notes", "Publish the go/no-go page to space ENG" |
| **Atlassian MCP server** (`rovo:mcp`) | The same tools in Claude, Cursor or VS Code: your coding agent can check readiness before it opens the release PR |

## How the score works

The score is deterministic and explainable. The LLM never invents it, it only explains it.

| Check | Weight | Signal |
|---|---|---|
| Scope completion | 25 | Share of work items in the version that are done |
| Open high-priority bugs | 25 | Any open Highest/High/Critical bug. **Any one of them forces No-go** |
| Flagged or blocked work | 10 | Jira "Flagged", status or label containing "block" |
| Ownership | 10 | Open items with no assignee |
| Stale in-progress work | 10 | In progress with no update for 7+ days |
| Late scope churn | 10 | Items added in the final week before the release date |
| Release notes | 10 | A Confluence page with release notes for this version exists |

Verdict: GO at 85 or more, GO WITH RISKS from 60 to 84, NO-GO below 60 or when a high-priority bug is open.
Each check is stored in Forge storage every time it runs, so the page shows how readiness trends toward release day.

## Project layout

```
manifest.yml            Forge modules: projectPage, rovo:agent, rovo:mcp, 5 actions
src/engine/             Pure scoring + release notes + Confluence go/no-go page (unit tested)
src/data/collect.js     Jira/Confluence REST via @forge/api (asUser, falls back to asApp)
src/data/history.js     Readiness trend in Forge KVS
src/actions.js          Rovo/MCP action handlers
src/resolvers.js        UI resolver
src/frontend/index.jsx  UI Kit project page
src/prompts/prompt.txt  Release Captain agent prompt
scripts/seed-demo.mjs   Creates a realistic demo project (SHIP) on a dev site
```

## Develop

```bash
npm install
npm test                # engine unit tests, no Atlassian account needed
forge register          # first time only, writes the real app id into manifest.yml
forge deploy && forge install --site <your-site>.atlassian.net --product jira
```

See [docs/DEPLOY.md](docs/DEPLOY.md) for the full walkthrough.

## License

MIT

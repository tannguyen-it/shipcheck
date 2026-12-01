# Devpost submission draft (Codegeist 2026)

**Category:** Apps for Software Teams
**Bonus prizes:** Best Agents (Rovo), Best app with Atlassian MCP

## Tagline
Know if your release is ready before you ship it: a 0-100 readiness score with a Go / No-go verdict, in Jira, Rovo and your coding agent.

## Inspiration
Every release ends with the same meeting: someone scrolls a Jira filter, someone asks "are the P1s closed?", someone
forgets the release notes. The context is all in Jira and Confluence, but nobody turns it into a decision.

## What it does
ShipCheck reads a Jira release (fix version) and its Confluence pages and returns a **readiness score from 0 to 100** and a
**Go / Go with risks / No-go** verdict. It explains every point across seven checks: scope completion, open high-priority bugs
(a hard stop), flagged or blocked work, ownership, stale work, late scope churn and release notes.

- **Jira project page:** score, verdict, top risks, checks with linked work items, readiness trend, release notes draft,
  and a one-click **go/no-go page in Confluence**.
- **Rovo agent "Release Captain":** "Is 2.4.0 ready?", "What's blocking?", "Draft release notes", "Publish the go/no-go page".
- **Atlassian MCP server:** the same tools inside Claude, Cursor or VS Code, so a coding agent can check readiness before it tags a release.

## How we built it
Forge (Node 22 runtime) with `jira:projectPage` (UI Kit), `rovo:agent`, five Rovo `action`s and `rovo:mcp`. The scoring engine is a
pure, unit-tested module shared by all three surfaces. Data comes from the Jira REST API (versions, JQL search) and the Confluence
REST API (CQL search, page create and update), called as the user. Every check is saved in Forge KVS to draw the trend.
No external services and no data leaves Atlassian. The app is **Runs on Atlassian** eligible.

## Challenges
Making the LLM useful without letting it make up the verdict. The agent never scores the release itself: it calls deterministic actions and explains the result.

## Accomplishments
One engine, three surfaces (UI, Rovo, MCP) and a verdict that people can audit line by line.

## What's next
Bitbucket signals (open PRs and failing builds on the release branch), JSM incident signals, and per-team weights.

## How it meets the requirements
Forge app with a manifest and Forge modules: `jira:projectPage`, `rovo:agent`, `action` ×5, `rovo:mcp` and `function`. It integrates with Jira, Confluence and Rovo.

## Testing instructions for judges
1. Install with the installation link (Jira + Confluence).
2. Create a Jira project with a release (Releases → Create version), add a few work items to it with Fix version set, and mark one
   High-priority Bug as In Progress.
3. Open the project → **ShipCheck** in the sidebar.
4. Open Rovo chat → **Release Captain** → "Is our next release ready to ship?"
5. MCP: connect the Atlassian Remote MCP server in Claude or Cursor and call `get-release-readiness`.

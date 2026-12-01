# ShipCheck privacy policy

_Last updated: 1 December 2026_

ShipCheck is an Atlassian Forge app. It runs entirely on Atlassian's Forge platform ("Runs on Atlassian").

**What it reads.** When someone opens the ShipCheck page or asks the Release Captain agent or MCP tools a question, ShipCheck
reads Jira versions and work items (summary, type, status, priority, assignee display name, labels, dates) and searches
Confluence page titles, using the permissions of the user who asked.

**What it stores.** Only readiness history: for each Jira project and version, the date, score (0-100) and verdict. This is
kept in Forge storage on Atlassian's infrastructure. No names, account IDs, emails or work item content are stored.

**What it sends elsewhere.** Nothing. ShipCheck makes no calls outside Atlassian and uses no third-party services or analytics.

**What it writes.** Only when a user explicitly asks, ShipCheck creates or updates a Confluence page with the go/no-go review.

**Deletion.** Uninstalling the app deletes its Forge storage.

**Contact.** Open an issue at https://github.com/tannguyen-it/shipcheck/issues

/**
 * Rovo actions. The same actions are exposed to Rovo agents (rovo:agent) and to
 * external AI clients like Claude, Cursor or VS Code through the Atlassian MCP server (rovo:mcp).
 */
import { collectSnapshot, getSiteUrl, listProjects, listVersions, publishConfluencePage } from './data/collect.js';
import { scoreRelease, summarize, VERDICT_LABEL } from './engine/score.js';
import { draftReleaseNotes, goNoGoStorage } from './engine/notes.js';
import { recordScore, getHistory } from './data/history.js';

// Rovo passes the issue/project the user is looking at in context; use it when the input is empty.
function projectFrom(payload) {
  return payload.projectKey || payload.context?.jira?.projectKey || payload.context?.jira?.issueKey?.split('-')[0];
}

const fail = (e) => `ShipCheck could not complete this: ${e.message || e}`;

export async function getReleaseReadiness(payload) {
  try {
    const snap = await collectSnapshot(projectFrom(payload), payload.version);
    const result = scoreRelease(snap);
    await recordScore(snap.projectKey, result);
    const history = await getHistory(snap.projectKey, result.version.id);
    let trend = '';
    if (history.length > 1) {
      const prev = history[history.length - 2];
      const d = result.score - prev.score;
      trend = `\nTrend: ${d >= 0 ? '+' : ''}${d} points since ${prev.at.slice(0, 10)} (${history.length} snapshots).`;
    }
    return summarize(result) + trend;
  } catch (e) {
    return fail(e);
  }
}

export async function listReleaseBlockers(payload) {
  try {
    const snap = await collectSnapshot(projectFrom(payload), payload.version);
    const result = scoreRelease(snap);
    const byKey = Object.fromEntries(snap.issues.map((i) => [i.key, i]));
    const blocking = new Set(
      result.checks.filter((c) => ['blockers', 'flagged', 'staleness', 'ownership'].includes(c.id)).flatMap((c) => c.issues)
    );
    if (!blocking.size) return `No blockers found for ${result.version.name}. Verdict: ${VERDICT_LABEL[result.verdict]}.`;
    const lines = [...blocking].map((k) => {
      const i = byKey[k];
      const why = result.checks.filter((c) => c.issues.includes(k) && c.id !== 'completion').map((c) => c.title);
      return `- ${k} "${i.summary}" (${i.type}, ${i.priority}, ${i.status}, ${i.assignee || 'unassigned'}): ${why.join('; ')}`;
    });
    return `Items putting ${result.version.name} at risk:\n${lines.join('\n')}`;
  } catch (e) {
    return fail(e);
  }
}

export async function draftNotes(payload) {
  try {
    const snap = await collectSnapshot(projectFrom(payload), payload.version);
    return draftReleaseNotes(snap, await getSiteUrl());
  } catch (e) {
    return fail(e);
  }
}

export async function publishGoNoGo(payload) {
  try {
    if (!payload.spaceKey) return 'Please tell me which Confluence space key to publish the go/no-go page in.';
    const snap = await collectSnapshot(projectFrom(payload), payload.version);
    const result = scoreRelease(snap);
    const site = await getSiteUrl();
    const url = await publishConfluencePage(
      payload.spaceKey,
      `Go/no-go: ${snap.projectKey} ${result.version.name}`,
      goNoGoStorage(result, site)
    );
    return `Published the go/no-go page for ${result.version.name} (${result.score}/100, ${VERDICT_LABEL[result.verdict]}): ${url}`;
  } catch (e) {
    return fail(e);
  }
}

export async function listReleases(payload) {
  try {
    const key = projectFrom(payload);
    if (!key) {
      const projects = await listProjects();
      return `Projects: ${projects.map((p) => `${p.key} (${p.name})`).join(', ')}. Ask again with a project key.`;
    }
    const versions = await listVersions(String(key).toUpperCase());
    if (!versions.length) return `${key} has no releases.`;
    return versions
      .map((v) => `- ${v.name}${v.releaseDate ? `, due ${v.releaseDate}` : ''}${v.released ? ', released' : ''}`)
      .join('\n');
  } catch (e) {
    return fail(e);
  }
}

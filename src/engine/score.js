/**
 * ShipCheck readiness engine.
 *
 * Pure functions only: no Forge imports, so the whole scoring model is unit
 * tested offline and reused by the Jira page, the Rovo actions and the MCP tools.
 *
 * Input "snapshot" shape (built by src/data/collect.js):
 * {
 *   version: { id, name, releaseDate?: 'YYYY-MM-DD', released: boolean },
 *   issues: [{ key, summary, type, status, statusCategory: 'new'|'indeterminate'|'done',
 *              priority, assignee?: string|null, labels: string[], flagged: boolean,
 *              created: ISO, updated: ISO, resolutiondate?: ISO|null, reopenCount?: number }],
 *   releaseNotes?: { found: boolean, title?: string, url?: string },
 *   now: ISO   // injected for deterministic tests
 * }
 */

const DAY = 24 * 60 * 60 * 1000;

export const HIGH_PRIORITIES = ['highest', 'blocker', 'critical', 'high'];
const BUG_TYPES = ['bug', 'defect', 'incident'];

const isOpen = (i) => i.statusCategory !== 'done';
const isHigh = (i) => HIGH_PRIORITIES.includes(String(i.priority || '').toLowerCase());
const isBug = (i) => BUG_TYPES.includes(String(i.type || '').toLowerCase());
const daysBetween = (a, b) => (new Date(b).getTime() - new Date(a).getTime()) / DAY;

/** Each check returns { id, title, weight, score (0..1), severity, detail, issues[] } */
const CHECKS = [
  {
    id: 'completion',
    title: 'Scope completion',
    weight: 25,
    run(s) {
      const total = s.issues.length;
      if (!total) return { score: 0, detail: 'No work items are assigned to this version yet.', issues: [] };
      const done = s.issues.filter((i) => !isOpen(i)).length;
      const open = s.issues.filter(isOpen);
      return {
        score: done / total,
        detail: `${done} of ${total} work items are done (${Math.round((100 * done) / total)}%).`,
        issues: open.map((i) => i.key),
      };
    },
  },
  {
    id: 'blockers',
    title: 'Open high-priority bugs',
    weight: 25,
    run(s) {
      const blockers = s.issues.filter((i) => isOpen(i) && isBug(i) && isHigh(i));
      // Every open high-priority bug costs 50% of this check; two or more zero it.
      return {
        score: Math.max(0, 1 - blockers.length * 0.5),
        detail: blockers.length
          ? `${blockers.length} high-priority bug(s) still open.`
          : 'No open high-priority bugs.',
        issues: blockers.map((i) => i.key),
      };
    },
  },
  {
    id: 'flagged',
    title: 'Flagged or blocked work',
    weight: 10,
    run(s) {
      const flagged = s.issues.filter(
        (i) => isOpen(i) && (i.flagged || /block/i.test(i.status || '') || (i.labels || []).some((l) => /block/i.test(l)))
      );
      return {
        score: Math.max(0, 1 - flagged.length * 0.34),
        detail: flagged.length ? `${flagged.length} item(s) are flagged or blocked.` : 'Nothing is flagged or blocked.',
        issues: flagged.map((i) => i.key),
      };
    },
  },
  {
    id: 'ownership',
    title: 'Ownership',
    weight: 10,
    run(s) {
      const open = s.issues.filter(isOpen);
      const orphan = open.filter((i) => !i.assignee);
      return {
        score: open.length ? 1 - orphan.length / open.length : 1,
        detail: orphan.length ? `${orphan.length} open item(s) have no assignee.` : 'Every open item has an owner.',
        issues: orphan.map((i) => i.key),
      };
    },
  },
  {
    id: 'staleness',
    title: 'Stale in-progress work',
    weight: 10,
    run(s) {
      const stale = s.issues.filter((i) => i.statusCategory === 'indeterminate' && daysBetween(i.updated, s.now) > 7);
      return {
        score: Math.max(0, 1 - stale.length * 0.25),
        detail: stale.length
          ? `${stale.length} in-progress item(s) have not moved for more than 7 days.`
          : 'All in-progress work moved in the last week.',
        issues: stale.map((i) => i.key),
      };
    },
  },
  {
    id: 'churn',
    title: 'Late scope churn',
    weight: 10,
    run(s) {
      const rd = s.version.releaseDate;
      if (!rd) return { score: 1, detail: 'No release date set, churn not measured.', issues: [] };
      // Items created within 7 days before the release date (or after it) are late additions.
      const late = s.issues.filter((i) => daysBetween(i.created, rd) < 7);
      const ratio = s.issues.length ? late.length / s.issues.length : 0;
      return {
        score: Math.max(0, 1 - ratio * 2),
        detail: late.length
          ? `${late.length} item(s) were added in the final week before the release date.`
          : 'No late additions in the final week.',
        issues: late.map((i) => i.key),
      };
    },
  },
  {
    id: 'notes',
    title: 'Release notes',
    weight: 10,
    run(s) {
      const found = !!(s.releaseNotes && s.releaseNotes.found);
      return {
        score: found ? 1 : 0,
        detail: found
          ? `Release notes found: "${s.releaseNotes.title}".`
          : 'No Confluence page with release notes for this version.',
        issues: [],
        link: found ? s.releaseNotes.url : undefined,
      };
    },
  },
];

export const CHECK_IDS = CHECKS.map((c) => c.id);

function severity(score) {
  if (score >= 0.9) return 'pass';
  if (score >= 0.5) return 'warn';
  return 'fail';
}

/**
 * Score a snapshot. Returns a fully explained, deterministic verdict.
 */
export function scoreRelease(snapshot) {
  const s = { ...snapshot, issues: snapshot.issues || [], now: snapshot.now || new Date().toISOString() };
  const checks = CHECKS.map((c) => {
    const r = c.run(s);
    const score = Math.min(1, Math.max(0, r.score));
    return { id: c.id, title: c.title, weight: c.weight, severity: severity(score), ...r, score };
  });
  const totalWeight = checks.reduce((a, c) => a + c.weight, 0);
  const score = Math.round((100 * checks.reduce((a, c) => a + c.weight * c.score, 0)) / totalWeight);

  const hardStops = checks.filter((c) => c.id === 'blockers' && c.issues.length > 0);
  let verdict;
  if (hardStops.length || !s.issues.length) verdict = 'NO_GO';
  else if (score >= 85) verdict = 'GO';
  else if (score >= 60) verdict = 'GO_WITH_RISKS';
  else verdict = 'NO_GO';

  let daysToRelease = null;
  if (s.version.releaseDate) daysToRelease = Math.ceil(daysBetween(s.now, s.version.releaseDate + 'T23:59:59Z'));

  return {
    version: s.version,
    score,
    verdict,
    daysToRelease,
    checks,
    topRisks: checks
      .filter((c) => c.severity !== 'pass')
      .sort((a, b) => b.weight * (1 - b.score) - a.weight * (1 - a.score))
      .slice(0, 3)
      .map((c) => ({ id: c.id, title: c.title, detail: c.detail, issues: c.issues.slice(0, 10) })),
    generatedAt: s.now,
  };
}

export const VERDICT_LABEL = { GO: 'Go', GO_WITH_RISKS: 'Go with risks', NO_GO: 'No-go' };

/** Plain-text summary used by Rovo actions and MCP tools (LLM friendly). */
export function summarize(result) {
  const lines = [
    `Release ${result.version.name}: readiness ${result.score}/100, verdict ${VERDICT_LABEL[result.verdict]}.`,
  ];
  if (result.daysToRelease !== null) lines.push(`Release date in ${result.daysToRelease} day(s).`);
  for (const c of result.checks) {
    const tag = c.severity.toUpperCase();
    const keys = c.issues.length ? ` [${c.issues.slice(0, 10).join(', ')}${c.issues.length > 10 ? ', …' : ''}]` : '';
    lines.push(`- ${tag} ${c.title} (${Math.round(c.score * 100)}%): ${c.detail}${keys}`);
  }
  return lines.join('\n');
}

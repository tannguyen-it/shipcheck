import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scoreRelease, summarize } from '../src/engine/score.js';
import { draftReleaseNotes, goNoGoStorage } from '../src/engine/notes.js';

const NOW = '2026-12-10T10:00:00.000Z';
const base = (over = {}) => ({
  key: 'SHIP-1', summary: 'Thing', type: 'Story', status: 'Done', statusCategory: 'done', priority: 'Medium',
  assignee: 'Ana', labels: [], flagged: false, created: '2026-11-01T00:00:00Z', updated: '2026-12-09T00:00:00Z', ...over,
});
const snap = (issues, extra = {}) => ({
  version: { id: '1', name: '2.4.0', releaseDate: '2026-12-20', released: false },
  issues, releaseNotes: { found: true, title: '2.4.0 release notes', url: 'u' }, now: NOW, ...extra,
});

test('all done + notes = GO 100', () => {
  const r = scoreRelease(snap([base(), base({ key: 'SHIP-2' })]));
  assert.equal(r.score, 100);
  assert.equal(r.verdict, 'GO');
  assert.equal(r.daysToRelease, 11);
  assert.equal(r.topRisks.length, 0);
});

test('open high-priority bug is a hard NO_GO', () => {
  const r = scoreRelease(snap([
    ...Array.from({ length: 9 }, (_, i) => base({ key: `SHIP-${i}` })),
    base({ key: 'SHIP-99', type: 'Bug', priority: 'Highest', statusCategory: 'indeterminate', status: 'In Progress' }),
  ]));
  assert.equal(r.verdict, 'NO_GO');
  assert.ok(r.score > 60, 'score stays informative even when verdict is a hard stop');
  assert.deepEqual(r.checks.find((c) => c.id === 'blockers').issues, ['SHIP-99']);
  assert.equal(r.topRisks[0].id, 'blockers');
});

test('stale, orphan, flagged and late items are detected', () => {
  const r = scoreRelease(snap([
    base(),
    base({ key: 'SHIP-2', statusCategory: 'indeterminate', status: 'In Progress', updated: '2026-11-20T00:00:00Z', assignee: null }),
    base({ key: 'SHIP-3', statusCategory: 'new', status: 'To Do', flagged: true, created: '2026-12-18T00:00:00Z' }),
  ], { releaseNotes: { found: false } }));
  const by = Object.fromEntries(r.checks.map((c) => [c.id, c]));
  assert.deepEqual(by.staleness.issues, ['SHIP-2']);
  assert.deepEqual(by.ownership.issues, ['SHIP-2']);
  assert.deepEqual(by.flagged.issues, ['SHIP-3']);
  assert.deepEqual(by.churn.issues, ['SHIP-3']);
  assert.equal(by.notes.score, 0);
  assert.notEqual(r.verdict, 'GO');
  assert.match(summarize(r), /readiness \d+\/100/);
});

test('empty version scores low and does not crash', () => {
  const r = scoreRelease(snap([], { releaseNotes: undefined, version: { id: '2', name: '3.0', released: false } }));
  assert.equal(r.verdict, 'NO_GO');
  assert.equal(r.daysToRelease, null);
});

test('release notes group by type and link issues', () => {
  const md = draftReleaseNotes(snap([base(), base({ key: 'SHIP-2', type: 'Bug', summary: 'Crash fix' }),
    base({ key: 'SHIP-3', statusCategory: 'new', status: 'To Do', summary: 'Later' })]), 'https://x.atlassian.net');
  assert.match(md, /## New features[\s\S]*SHIP-1/);
  assert.match(md, /## Fixes\n\n- Crash fix \(\[SHIP-2\]\(https:\/\/x.atlassian.net\/browse\/SHIP-2\)\)/);
  assert.match(md, /## Known open items[\s\S]*Later/);
});

test('go/no-go storage escapes HTML', () => {
  const r = scoreRelease(snap([base({ summary: '<script>' })], { version: { id: '1', name: '<b>1</b>', released: false } }));
  const xml = goNoGoStorage(r);
  assert.ok(!xml.includes('<b>1</b>'));
  assert.match(xml, /ac:name="status"/);
});

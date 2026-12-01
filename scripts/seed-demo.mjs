#!/usr/bin/env node
/**
 * Seed a demo Jira project + Confluence page so ShipCheck has realistic data for testing and the video.
 *
 * Usage (PowerShell):
 *   $env:SITE="https://your-site.atlassian.net"; $env:FORGE_EMAIL="you@example.com"; $env:FORGE_API_TOKEN="..."
 *   node scripts/seed-demo.mjs
 *
 * Creates project SHIP with releases 2.4.0 (due in 9 days, mostly ready, with risks) and 2.5.0 (early),
 * plus a "2.3.0 release notes" Confluence page. Safe to re-run: existing project/versions are reused.
 */
const SITE = (process.env.SITE || '').replace(/\/$/, '');
const EMAIL = process.env.FORGE_EMAIL;
const TOKEN = process.env.FORGE_API_TOKEN;
if (!SITE || !EMAIL || !TOKEN) {
  console.error('Set SITE, FORGE_EMAIL and FORGE_API_TOKEN first.');
  process.exit(1);
}
const AUTH = 'Basic ' + Buffer.from(`${EMAIL}:${TOKEN}`).toString('base64');
const KEY = process.env.PROJECT_KEY || 'SHIP';

async function api(method, path, body) {
  const res = await fetch(SITE + path, {
    method,
    headers: { Authorization: AUTH, Accept: 'application/json', 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${text.slice(0, 400)}`);
  return text ? JSON.parse(text) : null;
}
const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

async function ensureProject() {
  try {
    return await api('GET', `/rest/api/3/project/${KEY}`);
  } catch {
    const me = await api('GET', '/rest/api/3/myself');
    console.log(`Creating project ${KEY}…`);
    await api('POST', '/rest/api/3/project', {
      key: KEY,
      name: 'Shipyard Mobile',
      projectTypeKey: 'software',
      projectTemplateKey: 'com.pyxis.greenhopper.jira:gh-simplified-scrum-classic',
      leadAccountId: me.accountId,
      assigneeType: 'UNASSIGNED',
    });
    return api('GET', `/rest/api/3/project/${KEY}`);
  }
}

async function ensureVersion(project, name, releaseDate, startDate) {
  const versions = await api('GET', `/rest/api/3/project/${KEY}/versions`);
  const v = versions.find((x) => x.name === name);
  if (v) return v;
  return api('POST', '/rest/api/3/version', { name, projectId: Number(project.id), releaseDate, startDate });
}

async function transition(key, targetCategory) {
  if (targetCategory === 'new') return;
  const { transitions } = await api('GET', `/rest/api/3/issue/${key}/transitions`);
  const t = transitions.find((x) => x.to?.statusCategory?.key === targetCategory);
  if (t) await api('POST', `/rest/api/3/issue/${key}/transitions`, { transition: { id: t.id } });
}

const ISSUES = [
  // [type, summary, priority, category, assignToMe, flagged-label]
  ['Story', 'Offline mode for trip itineraries', 'High', 'done', true],
  ['Story', 'Apple Pay checkout', 'High', 'done', true],
  ['Story', 'Push notifications for gate changes', 'Medium', 'done', true],
  ['Story', 'Dark mode across booking flow', 'Low', 'done', true],
  ['Task', 'Upgrade payments SDK to v5', 'Medium', 'done', true],
  ['Task', 'Accessibility audit fixes on search screen', 'Medium', 'done', true],
  ['Bug', 'Crash when rotating device on seat map', 'High', 'done', true],
  ['Bug', 'Duplicate charge when retrying failed payment', 'Highest', 'indeterminate', true],
  ['Story', 'Share itinerary via link', 'Medium', 'indeterminate', true],
  ['Task', 'Load test booking API at 5k rps', 'High', 'indeterminate', false, 'blocked'],
  ['Bug', 'Wrong currency symbol for VND', 'Medium', 'new', false],
  ['Story', 'Loyalty points balance widget', 'Low', 'new', true],
];

async function main() {
  const project = await ensureProject();
  const v24 = await ensureVersion(project, '2.4.0', day(9), day(-21));
  await ensureVersion(project, '2.5.0', day(40), day(10));
  const me = await api('GET', '/rest/api/3/myself');
  const types = await api('GET', `/rest/api/3/issuetype/project?projectId=${project.id}`);
  const typeId = (n) => (types.find((t) => t.name === n) || types.find((t) => t.name === 'Task') || types[0]).id;

  const existing = await api('POST', '/rest/api/3/search/jql', { jql: `fixVersion = ${v24.id}`, fields: ['summary'], maxResults: 100 });
  const have = new Set((existing.issues || []).map((i) => i.fields.summary));

  for (const [type, summary, priority, cat, mine, label] of ISSUES) {
    if (have.has(summary)) continue;
    const fields = {
      project: { id: project.id },
      issuetype: { id: typeId(type) },
      summary,
      fixVersions: [{ id: v24.id }],
      labels: label ? [label] : [],
    };
    let created;
    try {
      created = await api('POST', '/rest/api/3/issue', { fields: { ...fields, priority: { name: priority } } });
    } catch {
      created = await api('POST', '/rest/api/3/issue', { fields }); // priority field may be hidden on the screen
    }
    if (mine) await api('PUT', `/rest/api/3/issue/${created.key}/assignee`, { accountId: me.accountId });
    await transition(created.key, cat);
    console.log(`  ${created.key} ${summary} -> ${cat}`);
  }

  // Confluence: release notes for the *previous* version only, so 2.4.0 shows the "missing notes" risk.
  try {
    const spaces = await api('GET', '/wiki/api/v2/spaces?limit=5');
    const space = spaces.results?.[0];
    if (space) {
      const title = '2.3.0 release notes';
      const found = await api('GET', `/wiki/api/v2/spaces/${space.id}/pages?title=${encodeURIComponent(title)}`);
      if (!found.results?.length) {
        await api('POST', '/wiki/api/v2/pages', {
          spaceId: space.id,
          status: 'current',
          title,
          body: { representation: 'storage', value: '<p>Release notes for 2.3.0.</p>' },
        });
      }
      console.log(`Confluence space for go/no-go pages: ${space.key}`);
    }
  } catch (e) {
    console.log('Confluence step skipped:', e.message);
  }
  console.log(`Done. Open ${SITE}/jira/software/projects/${KEY} → ShipCheck in the sidebar.`);
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});

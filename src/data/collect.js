import { asUser, asApp, route } from '@forge/api';

/** Call a product API as the user, falling back to the app identity (e.g. when user consent is missing). */
async function call(product, r, opts = {}) {
  const fn = product === 'jira' ? 'requestJira' : 'requestConfluence';
  let res;
  try {
    res = await asUser()[fn](r, { headers: { Accept: 'application/json', ...(opts.headers || {}) }, ...opts });
  } catch (e) {
    res = null;
  }
  if (!res || res.status === 401 || res.status === 403) {
    res = await asApp()[fn](r, { headers: { Accept: 'application/json', ...(opts.headers || {}) }, ...opts });
  }
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`${product} API ${res.status}: ${text.slice(0, 300)}`);
  }
  return res.status === 204 ? null : res.json();
}
const jira = (r, o) => call('jira', r, o);
const confluence = (r, o) => call('confluence', r, o);

export async function listProjects() {
  const data = await jira(route`/rest/api/3/project/search?maxResults=50&orderBy=name`);
  return (data.values || []).map((p) => ({ key: p.key, name: p.name, id: p.id }));
}

export async function listVersions(projectKey) {
  const versions = await jira(route`/rest/api/3/project/${projectKey}/versions`);
  return versions
    .filter((v) => !v.archived)
    .map((v) => ({ id: v.id, name: v.name, releaseDate: v.releaseDate || null, released: !!v.released }));
}

/** Pick a version by name/id, else the next unreleased one (earliest release date first). */
export async function resolveVersion(projectKey, versionName) {
  const versions = await listVersions(projectKey);
  if (!versions.length) throw new Error(`Project ${projectKey} has no versions. Create a release in Jira first.`);
  if (versionName) {
    const want = String(versionName).trim().toLowerCase();
    const v = versions.find((x) => x.name.toLowerCase() === want || x.id === want);
    if (v) return v;
    const partial = versions.find((x) => x.name.toLowerCase().includes(want));
    if (partial) return partial;
    throw new Error(`Version "${versionName}" not found in ${projectKey}. Available: ${versions.map((v) => v.name).join(', ')}`);
  }
  const unreleased = versions.filter((v) => !v.released);
  unreleased.sort((a, b) => (a.releaseDate || '9999').localeCompare(b.releaseDate || '9999'));
  return unreleased[0] || versions[versions.length - 1];
}

let flaggedFieldId; // cached per invocation container
async function getFlaggedFieldId() {
  if (flaggedFieldId !== undefined) return flaggedFieldId;
  try {
    const fields = await jira(route`/rest/api/3/field`);
    const f = fields.find((x) => x.name === 'Flagged');
    flaggedFieldId = f ? f.id : null;
  } catch {
    flaggedFieldId = null;
  }
  return flaggedFieldId;
}

export async function fetchVersionIssues(versionId) {
  const flagged = await getFlaggedFieldId();
  const fields = ['summary', 'issuetype', 'status', 'priority', 'assignee', 'labels', 'created', 'updated', 'resolutiondate'];
  if (flagged) fields.push(flagged);
  const issues = [];
  let nextPageToken;
  do {
    const body = { jql: `fixVersion = ${Number(versionId)} ORDER BY priority DESC, key ASC`, fields, maxResults: 100 };
    if (nextPageToken) body.nextPageToken = nextPageToken;
    const page = await jira(route`/rest/api/3/search/jql`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    for (const i of page.issues || []) {
      const f = i.fields;
      issues.push({
        key: i.key,
        summary: f.summary,
        type: f.issuetype?.name,
        status: f.status?.name,
        statusCategory: f.status?.statusCategory?.key || 'new',
        priority: f.priority?.name,
        assignee: f.assignee?.displayName || null,
        labels: f.labels || [],
        flagged: !!(flagged && f[flagged] && (Array.isArray(f[flagged]) ? f[flagged].length : true)),
        created: f.created,
        updated: f.updated,
        resolutiondate: f.resolutiondate || null,
      });
    }
    nextPageToken = page.nextPageToken;
  } while (nextPageToken && issues.length < 1000);
  return issues;
}

export async function findReleaseNotes(version) {
  try {
    const name = version.name.replace(/"/g, '');
    const cql = `type = page AND title ~ "${name}" AND (title ~ "release notes" OR text ~ "release notes")`;
    const data = await confluence(route`/wiki/rest/api/search?cql=${cql}&limit=10`);
    // Ignore ShipCheck's own go/no-go pages: they mention "release notes" but are not release notes.
    const hit = (data.results || []).find((r) => !/^go\/no-go/i.test(r.content?.title || r.title || ''));
    if (!hit) return { found: false };
    const base = data._links?.base || '';
    return { found: true, title: hit.content?.title || hit.title, url: base + (hit.url || hit.content?._links?.webui || '') };
  } catch (e) {
    // Confluence may not be installed on the site: treat as "not found" but say why.
    return { found: false, error: String(e.message || e) };
  }
}

export async function collectSnapshot(projectKey, versionName) {
  if (!projectKey) throw new Error('projectKey is required');
  const key = String(projectKey).trim().toUpperCase();
  const version = await resolveVersion(key, versionName);
  const [issues, releaseNotes] = await Promise.all([fetchVersionIssues(version.id), findReleaseNotes(version)]);
  return { projectKey: key, version, issues, releaseNotes, now: new Date().toISOString() };
}

export async function getSiteUrl() {
  try {
    const info = await jira(route`/rest/api/3/serverInfo`);
    return info.baseUrl || '';
  } catch {
    return '';
  }
}

/** Create (or update) a Confluence page. Returns its URL. */
export async function publishConfluencePage(spaceKey, title, storageBody) {
  const spaces = await confluence(route`/wiki/api/v2/spaces?keys=${spaceKey}`);
  const space = (spaces.results || [])[0];
  if (!space) throw new Error(`Confluence space ${spaceKey} not found`);
  const existing = await confluence(route`/wiki/api/v2/spaces/${space.id}/pages?title=${title}&body-format=storage`);
  const page = (existing.results || [])[0];
  let saved;
  if (page) {
    saved = await confluence(route`/wiki/api/v2/pages/${page.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: page.id,
        status: 'current',
        title,
        body: { representation: 'storage', value: storageBody },
        version: { number: (page.version?.number || 1) + 1, message: 'Updated by ShipCheck' },
      }),
    });
  } else {
    saved = await confluence(route`/wiki/api/v2/pages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ spaceId: space.id, status: 'current', title, body: { representation: 'storage', value: storageBody } }),
    });
  }
  return (saved._links?.base || '') + (saved._links?.webui || '');
}

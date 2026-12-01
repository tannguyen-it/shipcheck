import ResolverModule from '@forge/resolver';

// Interop guard: the CommonJS package can surface as a namespace object when bundled.
const Resolver = ResolverModule.default || ResolverModule;
import { collectSnapshot, listVersions, getSiteUrl, publishConfluencePage } from './data/collect.js';
import { scoreRelease } from './engine/score.js';
import { draftReleaseNotes, goNoGoStorage } from './engine/notes.js';
import { recordScore, getHistory } from './data/history.js';

const resolver = new Resolver();

resolver.define('getVersions', async ({ payload, context }) => {
  const projectKey = payload.projectKey || context.extension?.project?.key;
  return { projectKey, versions: await listVersions(projectKey) };
});

resolver.define('getReadiness', async ({ payload, context }) => {
  const projectKey = payload.projectKey || context.extension?.project?.key;
  const snap = await collectSnapshot(projectKey, payload.versionId);
  const result = scoreRelease(snap);
  await recordScore(snap.projectKey, result);
  const [history, siteUrl] = await Promise.all([getHistory(snap.projectKey, result.version.id), getSiteUrl()]);
  const issues = Object.fromEntries(snap.issues.map((i) => [i.key, i]));
  return { result, history, siteUrl, issues, releaseNotes: snap.releaseNotes };
});

resolver.define('draftNotes', async ({ payload, context }) => {
  const projectKey = payload.projectKey || context.extension?.project?.key;
  const snap = await collectSnapshot(projectKey, payload.versionId);
  return draftReleaseNotes(snap, await getSiteUrl());
});

resolver.define('publishGoNoGo', async ({ payload, context }) => {
  const projectKey = payload.projectKey || context.extension?.project?.key;
  const snap = await collectSnapshot(projectKey, payload.versionId);
  const result = scoreRelease(snap);
  const url = await publishConfluencePage(
    payload.spaceKey,
    `Go/no-go: ${snap.projectKey} ${result.version.name}`,
    goNoGoStorage(result, await getSiteUrl())
  );
  return { url };
});

export const handler = resolver.getDefinitions();

import { kvs } from '@forge/kvs';

const MAX = 60;
const keyOf = (projectKey, versionId) => `history:${projectKey}:${versionId}`;

/** Keep a rolling log of readiness scores so teams see the trend toward release day. */
export async function recordScore(projectKey, result) {
  try {
    const k = keyOf(projectKey, result.version.id);
    const list = (await kvs.get(k)) || [];
    const last = list[list.length - 1];
    const entry = { at: result.generatedAt, score: result.score, verdict: result.verdict };
    // Collapse repeated runs within the same hour into one point.
    if (last && last.at.slice(0, 13) === entry.at.slice(0, 13)) list[list.length - 1] = entry;
    else list.push(entry);
    await kvs.set(k, list.slice(-MAX));
  } catch (e) {
    console.warn('history write failed', e);
  }
}

export async function getHistory(projectKey, versionId) {
  try {
    return (await kvs.get(keyOf(projectKey, versionId))) || [];
  } catch {
    return [];
  }
}

import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box,
  Button,
  ButtonGroup,
  CodeBlock,
  DynamicTable,
  Heading,
  Inline,
  LineChart,
  Link,
  Lozenge,
  ProgressBar,
  SectionMessage,
  Select,
  Spinner,
  Stack,
  Text,
  Textfield,
  useProductContext,
  xcss,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const VERDICT = {
  GO: { label: 'GO', appearance: 'success', msg: 'success' },
  GO_WITH_RISKS: { label: 'GO WITH RISKS', appearance: 'moved', msg: 'warning' },
  NO_GO: { label: 'NO-GO', appearance: 'removed', msg: 'error' },
};
const SEV = { pass: 'success', warn: 'moved', fail: 'removed' };
const scoreBox = xcss({ padding: 'space.200', borderRadius: 'border.radius', backgroundColor: 'elevation.surface.sunken' });

function IssueLinks({ keys, siteUrl, issues }) {
  if (!keys.length) return <Text>—</Text>;
  return (
    <Inline space="space.100" shouldWrap>
      {keys.slice(0, 8).map((k) => (
        <Link key={k} href={`${siteUrl}/browse/${k}`} openNewTab>
          {k}
        </Link>
      ))}
      {keys.length > 8 ? <Text>+{keys.length - 8} more</Text> : null}
    </Inline>
  );
}

function App() {
  const context = useProductContext();
  const projectKey = context?.extension?.project?.key;
  const [versions, setVersions] = useState(null);
  const [versionId, setVersionId] = useState(null);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [notes, setNotes] = useState(null);
  const [spaceKey, setSpaceKey] = useState('');
  const [published, setPublished] = useState(null);
  const [publishError, setPublishError] = useState(null);
  const [publishing, setPublishing] = useState(false);

  useEffect(() => {
    if (!projectKey) return;
    invoke('getVersions', { projectKey })
      .then((r) => {
        setVersions(r.versions);
        const next = r.versions.filter((v) => !v.released).sort((a, b) => (a.releaseDate || '9').localeCompare(b.releaseDate || '9'))[0];
        setVersionId((next || r.versions[0])?.id || null);
      })
      .catch((e) => setError(e.message));
  }, [projectKey]);

  const refresh = () => {
    if (!versionId) return;
    setLoading(true);
    setError(null);
    setNotes(null);
    setPublished(null);
    invoke('getReadiness', { projectKey, versionId })
      .then(setData)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };
  useEffect(refresh, [versionId]);

  if (error) return <SectionMessage appearance="error" title="ShipCheck hit a problem"><Text>{error}</Text></SectionMessage>;
  if (!versions) return <Spinner label="Loading releases" />;
  if (!versions.length)
    return (
      <SectionMessage appearance="information" title="No releases yet">
        <Text>Create a version under Releases in this project, add work items to it, then come back.</Text>
      </SectionMessage>
    );

  const options = versions.map((v) => ({ label: `${v.name}${v.released ? ' (released)' : ''}`, value: v.id }));
  const r = data?.result;
  const v = r && VERDICT[r.verdict];

  return (
    <Stack space="space.300">
      <Inline space="space.200" alignBlock="center" spread="space-between">
        <Heading size="large">ShipCheck: release readiness</Heading>
        <Inline space="space.100" alignBlock="center">
          <Box xcss={xcss({ width: '240px' })}>
            <Select
              options={options}
              value={options.find((o) => o.value === versionId)}
              onChange={(o) => setVersionId(o.value)}
            />
          </Box>
          <Button onClick={refresh} isDisabled={loading}>
            Re-check
          </Button>
        </Inline>
      </Inline>

      {loading || !r ? (
        <Spinner label="Checking release" />
      ) : (
        <Stack space="space.300">
          <Box xcss={scoreBox}>
            <Stack space="space.150">
              <Inline space="space.200" alignBlock="center">
                <Heading size="xlarge">{r.score}/100</Heading>
                <Lozenge appearance={v.appearance} isBold>
                  {v.label}
                </Lozenge>
                {r.daysToRelease !== null ? (
                  <Text>{r.daysToRelease >= 0 ? `${r.daysToRelease} day(s) to release` : `${-r.daysToRelease} day(s) overdue`}</Text>
                ) : null}
              </Inline>
              <ProgressBar value={r.score / 100} appearance={r.verdict === 'GO' ? 'success' : 'default'} ariaLabel="Readiness" />
            </Stack>
          </Box>

          {r.topRisks.length ? (
            <SectionMessage appearance={v.msg} title="Top risks">
              <Stack space="space.100">
                {r.topRisks.map((t) => (
                  <Text key={t.id}>
                    <Text weight="bold">{t.title}:</Text> {t.detail}
                  </Text>
                ))}
              </Stack>
            </SectionMessage>
          ) : (
            <SectionMessage appearance="success" title="All checks pass">
              <Text>This release looks ready to ship.</Text>
            </SectionMessage>
          )}

          <DynamicTable
            caption="Checks"
            head={{
              cells: [
                { key: 'check', content: 'Check' },
                { key: 'score', content: 'Score' },
                { key: 'detail', content: 'Detail' },
                { key: 'items', content: 'Work items' },
              ],
            }}
            rows={r.checks.map((c) => ({
              key: c.id,
              cells: [
                { key: 'check', content: <Text>{c.title} ({c.weight}%)</Text> },
                { key: 'score', content: <Lozenge appearance={SEV[c.severity]}>{Math.round(c.score * 100)}%</Lozenge> },
                { key: 'detail', content: <Text>{c.detail}</Text> },
                { key: 'items', content: <IssueLinks keys={c.id === 'completion' ? [] : c.issues} siteUrl={data.siteUrl} /> },
              ],
            }))}
          />

          {data.history.length > 1 ? (
            <LineChart
              title="Readiness trend"
              data={data.history.map((h) => ({ at: h.at.slice(5, 16).replace('T', ' '), score: h.score, series: 'Score' }))}
              xAccessor="at"
              yAccessor="score"
              colorAccessor="series"
            />
          ) : (
            <Text>Readiness is recorded every time someone checks this release, so a trend chart appears here after the next check.</Text>
          )}

          <Stack space="space.150">
            <Heading size="medium">Ship it</Heading>
            <ButtonGroup>
              <Button onClick={() => invoke('draftNotes', { projectKey, versionId }).then(setNotes).catch((e) => setError(e.message))}>
                Draft release notes
              </Button>
            </ButtonGroup>
            {notes ? <CodeBlock language="markdown" text={notes} /> : null}
            <Inline space="space.100" alignBlock="center">
              <Box xcss={xcss({ width: '200px' })}>
                <Textfield placeholder="Confluence space key" value={spaceKey} onChange={(e) => setSpaceKey(e.target.value)} />
              </Box>
              <Button
                appearance="primary"
                isDisabled={!spaceKey || publishing}
                onClick={() => {
                  setPublishing(true);
                  setPublishError(null);
                  setPublished(null);
                  invoke('publishGoNoGo', { projectKey, versionId, spaceKey: spaceKey.trim().toUpperCase() })
                    .then((x) => setPublished(x.url))
                    .catch((e) => setPublishError(e.message))
                    .finally(() => setPublishing(false));
                }}
              >
                Publish go/no-go page
              </Button>
            </Inline>
            {publishError ? (
              <SectionMessage appearance="warning" title="Could not publish">
                <Text>{publishError.replace(/^There was an error invoking the function - /, '')}</Text>
              </SectionMessage>
            ) : null}
            {published ? (
              <SectionMessage appearance="success" title="Published">
                <Link href={published} openNewTab>
                  Open the go/no-go page in Confluence
                </Link>
              </SectionMessage>
            ) : null}
          </Stack>
        </Stack>
      )}
    </Stack>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

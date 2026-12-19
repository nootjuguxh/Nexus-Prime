import { useApi } from "../api";
import {
  EmptyState,
  Loading,
  Notice,
  Panel,
  Pill,
  SectionHeading,
} from "../components/ui";
import type { ActivityReport } from "../types";

export function ActivitySection() {
  const { data, error } = useApi<ActivityReport>("/api/activity");
  if (!data && error) return <Notice tone="danger">{error}</Notice>;
  if (!data) return <Loading label="Loading development activity…" />;
  const build = data.status.build;
  const tests = data.status.tests;

  return (
    <div className="space-y-5">
      <SectionHeading
        eyebrow="Provenance"
        title="Development activity"
        description="Builds, tests, commits, and log entries are read from the recorded project state, not reconstructed."
      />

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel eyebrow="Now" title="Current task">
          {data.current_task ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <p className="font-mono text-[11px] text-faint">{data.current_task.id}</p>
                <Pill status={data.current_task.status} />
              </div>
              <p className="mt-2 text-base font-semibold text-white">{data.current_task.name}</p>
              <p className="mt-2 text-[13px] leading-6 text-muted">{data.current_task.description}</p>
            </>
          ) : (
            <p className="text-sm text-muted">No open task.</p>
          )}
        </Panel>
        <Panel eyebrow="Most recent" title="Latest completed implementation">
          {data.latest_completed[0] ? (
            <>
              <p className="font-mono text-[11px] text-faint">{data.latest_completed[0].id}</p>
              <p className="mt-2 text-base font-semibold text-white">{data.latest_completed[0].name}</p>
              <p className="mt-2 text-[13px] text-muted">{data.latest_completed[0].completion_date}</p>
            </>
          ) : (
            <EmptyState title="Nothing completed yet" />
          )}
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel eyebrow="Build" title="Latest build" action={<Pill status={build.status} />}>
          <p className="text-[13px] leading-6 text-muted">
            {build.message ?? build.compiler ?? "No build has been recorded."}
          </p>
          {build.stdout ? (
            <pre className="mt-3 max-h-52 overflow-auto rounded-lg border border-line-soft bg-ink px-3 py-2.5 font-mono text-[10px] leading-5 text-slate-400">
              {build.stdout}
            </pre>
          ) : null}
          {build.timestamp ? <p className="mt-2 font-mono text-[10px] text-faint">{build.timestamp}</p> : null}
        </Panel>
        <Panel eyebrow="Tests" title="Latest test run" action={<Pill status={tests.status} />}>
          <p className="text-[13px] leading-6 text-muted">
            {tests.message ??
              (tests.passed !== undefined
                ? `${tests.passed} passed, ${tests.failed ?? 0} failed`
                : "No test run has been recorded.")}
          </p>
          {tests.timestamp ? <p className="mt-2 font-mono text-[10px] text-faint">{tests.timestamp}</p> : null}
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel eyebrow={`${data.status.errors.length} recorded`} title="Errors">
          {data.status.errors.length === 0 ? (
            <p className="text-sm text-muted">No recorded errors.</p>
          ) : (
            <ul className="space-y-2">
              {data.status.errors.map((item) => (
                <li key={item} className="rounded-lg border border-danger/20 bg-danger/[0.05] px-3 py-2 text-[12px] leading-5 text-danger">
                  {item}
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel eyebrow={`${data.status.warnings.length} recorded`} title="Warnings">
          {data.status.warnings.length === 0 ? (
            <p className="text-sm text-muted">No recorded warnings.</p>
          ) : (
            <ul className="space-y-2">
              {data.status.warnings.map((item) => (
                <li key={item} className="rounded-lg border border-warn/20 bg-warn/[0.05] px-3 py-2 text-[12px] leading-5 text-warn">
                  {item}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <Panel eyebrow="DEVELOPMENT_LOG" title="Log entries">
          {data.entries.length === 0 ? (
            <EmptyState title="No log entries yet" />
          ) : (
            <ol className="relative space-y-4 border-l border-line-soft pl-4">
              {data.entries.map((entry) => (
                <li key={`${entry.timestamp}-${entry.summary}`} className="relative">
                  <span className="absolute -left-[21px] top-1.5 h-1.5 w-1.5 rounded-full bg-accent" />
                  <p className="font-mono text-[10px] text-faint">{entry.timestamp}</p>
                  <p className="mt-0.5 text-[13px] leading-6 text-slate-300">{entry.summary}</p>
                </li>
              ))}
            </ol>
          )}
        </Panel>
        <Panel eyebrow={`${data.commits.length} recent`} title="Git commits">
          {data.commits.length === 0 ? (
            <EmptyState title="No commits yet" />
          ) : (
            <ul className="divide-y divide-line-soft">
              {data.commits.map((commit) => (
                <li key={commit.hash} className="py-2.5 first:pt-0 last:pb-0">
                  <p className="text-[13px] leading-5 text-slate-200">{commit.subject}</p>
                  <p className="mt-0.5 font-mono text-[10px] text-faint">
                    <span className="text-accent">{commit.hash}</span> · {commit.date}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}

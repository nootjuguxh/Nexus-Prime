import { useMemo, useState } from "react";
import { formatBytes, useApi } from "../api";
import { EmptyState, Notice, Panel, Pill, SectionHeading } from "../components/ui";

interface AiReport {
  datasets: {
    raw: { path: string; file_count: number; bytes: number };
    processed: { path: string; file_count: number; bytes: number };
  };
}

interface DatasetEntry {
  dataset_id: string;
  source: string;
  license: { name: string; url: string };
  formats: string[];
  position_counts: Record<string, number>;
  split_counts: Record<string, number>;
  duplicate_count: number;
  rejected_count: number;
  source_size_bytes: number | null;
}

interface DatasetInventory {
  datasets: DatasetEntry[];
  raw_files: { path: string; size_bytes: number }[];
}

interface PlannedSource {
  name: string;
  source: string;
  count: string;
  format: string;
  licence: string;
  status: "planned" | "awaiting_integration";
}

const plannedSources: PlannedSource[] = [
  { name: "Master games", source: "Not imported", count: "—", format: "—", licence: "Verify licence", status: "planned" },
  { name: "Lichess evaluated positions", source: "CC0-1.0 export", count: "Sample target", format: "JSONL", licence: "CC0-1.0", status: "awaiting_integration" },
  { name: "Endgame tablebases", source: "Not integrated", count: "—", format: "—", licence: "External", status: "awaiting_integration" },
];

function splitLabel(splits: Record<string, number>): string {
  const train = splits.train ?? 0;
  const val = splits.val ?? 0;
  const test = splits.test ?? 0;
  if (!train && !val && !test) {
    return "—";
  }
  return `train ${train} · val ${val} · test ${test}`;
}

export function DatasetLibrarySection() {
  const ai = useApi<AiReport>("/api/ai");
  const inventory = useApi<DatasetInventory>("/api/datasets");
  const [query, setQuery] = useState("");
  const needle = query.toLowerCase();

  const datasets = useMemo(
    () =>
      (inventory.data?.datasets ?? []).filter((dataset) =>
        `${dataset.dataset_id} ${dataset.source} ${dataset.license.name}`.toLowerCase().includes(needle),
      ),
    [inventory.data, needle],
  );
  const planned = useMemo(
    () => plannedSources.filter((row) => `${row.name} ${row.source}`.toLowerCase().includes(needle)),
    [needle],
  );

  return (
    <div className="space-y-5">
      <SectionHeading eyebrow="Data inventory" title="Dataset Library" description="Live processed-file usage from this workspace, plus registered manifests and projected external sources. V6 NNUE labels live under datasets/processed." action={<><span className="chip border-accent/25 text-accent">Live registry</span><button className="btn btn-ghost" disabled>Import dataset</button></>} />
      {ai.error ? <Notice tone="warn">Live dataset usage unavailable: {ai.error}</Notice> : null}
      {inventory.error ? <Notice tone="warn">Dataset registry unavailable: {inventory.error}</Notice> : null}
      {inventory.data ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Panel eyebrow="Registered datasets" title="Processed inventory">
            <p className="stat-value text-xl text-white">{inventory.data.datasets.length}</p>
            <p className="mt-1 text-xs text-muted">Validated manifests discovered by the backend.</p>
          </Panel>
          <Panel eyebrow="Raw files" title="Source inventory">
            <p className="stat-value text-xl text-white">{inventory.data.raw_files.length}</p>
            <p className="mt-1 text-xs text-muted">Files under datasets/raw.</p>
          </Panel>
        </div>
      ) : null}
      {ai.data ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Panel eyebrow="Raw data" title={ai.data.datasets.raw.path}><p className="stat-value text-xl text-white">{ai.data.datasets.raw.file_count} files</p><p className="mt-1 text-xs text-muted">{ai.data.datasets.raw.bytes.toLocaleString()} bytes</p></Panel>
          <Panel eyebrow="Processed data" title={ai.data.datasets.processed.path}><p className="stat-value text-xl text-white">{ai.data.datasets.processed.file_count} files</p><p className="mt-1 text-xs text-muted">{ai.data.datasets.processed.bytes.toLocaleString()} bytes</p></Panel>
        </div>
      ) : null}
      <Panel title="Processed datasets" action={<input className="field w-48" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter datasets" />}>
        {inventory.error ? (
          <EmptyState title="Dataset registry unavailable" detail={inventory.error} />
        ) : inventory.data ? (
          datasets.length ? (
            <div className="overflow-auto">
              <table className="w-full min-w-[860px] text-left text-sm">
                <thead><tr className="border-b border-line-soft text-[10px] uppercase tracking-[.16em] text-faint"><th className="py-2">Dataset</th><th>Source</th><th>Positions</th><th>Splits</th><th>Licence</th><th>Format</th><th>Status</th></tr></thead>
                <tbody className="divide-y divide-line-soft">
                  {datasets.map((dataset) => (
                    <tr key={dataset.dataset_id}>
                      <td className="py-3 font-mono text-xs text-accent">{dataset.dataset_id}</td>
                      <td className="text-muted">{dataset.source}</td>
                      <td className="font-mono text-slate-300">{dataset.position_counts.accepted ?? "—"}</td>
                      <td className="font-mono text-[11px] text-slate-300">{splitLabel(dataset.split_counts)}</td>
                      <td className="text-muted">{dataset.license.name}</td>
                      <td className="text-slate-300">{(dataset.formats ?? []).join(", ") || "—"}</td>
                      <td><Pill status={dataset.position_counts.accepted ? "implemented" : "planned"} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-3 text-[11px] leading-5 text-faint">
                Duplicates removed: {datasets.reduce((total, dataset) => total + dataset.duplicate_count, 0)} · Rejected: {datasets.reduce((total, dataset) => total + dataset.rejected_count, 0)} · Source sizes: {datasets.reduce((total, dataset) => total + (dataset.source_size_bytes ?? 0), 0).toLocaleString()} bytes
              </p>
            </div>
          ) : (
            <EmptyState title="No validated datasets found" detail="Import a licensed PGN or FEN sample to create a processed manifest." />
          )
        ) : (
          <EmptyState title="Loading dataset registry" />
        )}
      </Panel>
      {inventory.data?.raw_files.length ? (
        <Panel eyebrow="Source inventory" title="Raw files">
          <ul className="space-y-2">
            {inventory.data.raw_files.map((file) => (
              <li key={file.path} className="flex items-center justify-between gap-3 panel-inset px-3 py-2">
                <span className="truncate font-mono text-xs text-slate-300">{file.path}</span>
                <span className="shrink-0 text-[11px] text-muted">{formatBytes(file.size_bytes)}</span>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}
      <Panel title="Planned and external sources" action={<span className="chip border-warn/25 text-warn">Projection</span>}>
        <div className="overflow-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead><tr className="border-b border-line-soft text-[10px] uppercase tracking-[.16em] text-faint"><th className="py-2">Dataset</th><th>Source</th><th>Positions</th><th>Format</th><th>Licence</th><th>Status</th></tr></thead>
            <tbody className="divide-y divide-line-soft">
              {planned.length ? planned.map((row) => <tr key={row.name}><td className="py-3 font-medium text-slate-200">{row.name}</td><td className="text-muted">{row.source}</td><td className="font-mono text-slate-300">{row.count}</td><td className="text-slate-300">{row.format}</td><td className="text-muted">{row.licence}</td><td><Pill status={row.status} /></td></tr>) : <tr><td colSpan={6} className="py-6 text-center text-xs text-faint">No planned sources match this filter.</td></tr>}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

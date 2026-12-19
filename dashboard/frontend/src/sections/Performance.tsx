import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useApi } from "../api";
import {
  EmptyState,
  Loading,
  Notice,
  Panel,
  SectionHeading,
  Stat,
} from "../components/ui";
import type { PerformanceReport } from "../types";

const chartTip = {
  background: "#0f151b",
  border: "1px solid #22303a",
  borderRadius: 10,
  fontSize: 12,
};

function numberOrDash(value: number | null): string {
  return value === null || value === undefined ? "—" : value.toLocaleString();
}

export function PerformanceSection() {
  const { data, error } = useApi<PerformanceReport>("/api/performance");
  if (!data && error) return <Notice tone="danger">{error}</Notice>;
  if (!data) return <Loading label="Loading performance records…" />;

  const hasMatchRecord = data.wins !== null || data.draws !== null || data.losses !== null;
  const scorePoints = (data.wins ?? 0) + (data.draws ?? 0) / 2;
  const score = data.matches_played > 0 ? scorePoints / data.matches_played : null;

  return (
    <div className="space-y-5">
      <SectionHeading
        eyebrow="Measured, not asserted"
        title="Performance and candidate gates"
        description="Fixed-node benchmarks, saved matches, and the promotion rule. An absent Elo is reported as absent."
      />
      <Notice tone={data.nexus_elo === null ? "warn" : "info"}>{data.message}</Notice>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          label="Established Elo"
          value={data.nexus_elo === null ? "None" : data.nexus_elo.toLocaleString()}
          detail={
            data.nexus_elo === null
              ? "No full-match Elo has been established."
              : `Stockfish reference ${numberOrDash(data.stockfish_elo)}`
          }
          tone={data.nexus_elo === null ? "warn" : "accent"}
        />
        <Stat
          label="Matches played"
          value={data.matches_played.toLocaleString()}
          detail={hasMatchRecord ? `${numberOrDash(data.wins)}-${numberOrDash(data.draws)}-${numberOrDash(data.losses)} W-D-L` : "No saved match record."}
        />
        <Stat
          label="Score"
          value={score === null ? "—" : `${(score * 100).toFixed(1)}%`}
          detail="Only from the recorded match summary."
          tone={score !== null && score < 0.5 ? "danger" : "neutral"}
        />
        <Stat
          label="Search throughput"
          value={data.nodes_per_second === null ? "—" : `${Math.round(data.nodes_per_second / 1000).toLocaleString()}k`}
          detail={
            data.average_search_depth === null
              ? "Average depth unavailable."
              : `${data.average_search_depth.toFixed(1)} ply average depth · nodes/s`
          }
          tone="cyan"
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <Panel
          eyebrow={`${data.benchmarks.length} searches`}
          title="Fixed-node benchmarks"
          action={<span className="chip">Saved results</span>}
        >
          {data.benchmarks.length === 0 ? (
            <EmptyState title="No benchmark searches recorded" detail="Run the benchmark harness to populate this table." />
          ) : (
            <div className="max-h-[420px] overflow-auto">
              <table className="w-full min-w-[620px] text-left text-sm">
                <thead className="sticky top-0 bg-panel text-[10px] uppercase tracking-[.16em] text-faint">
                  <tr className="border-b border-line-soft">
                    <th className="py-2.5 pr-3 font-semibold">Profile · position</th>
                    <th className="py-2.5 pr-3 font-semibold">Depth</th>
                    <th className="py-2.5 pr-3 font-semibold">Nodes</th>
                    <th className="py-2.5 pr-3 font-semibold">NPS</th>
                    <th className="py-2.5 pr-3 font-semibold">Score</th>
                    <th className="py-2.5 font-semibold">Best</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-soft">
                  {data.benchmarks.map((result, index) => (
                    <tr key={`${result.profile}-${result.position}-${index}`} className="hover:bg-white/[0.02]">
                      <td className="py-2.5 pr-3">
                        <p className="text-[13px] text-slate-200">{result.profile}</p>
                        <p className="font-mono text-[10px] text-faint">{result.position}</p>
                      </td>
                      <td className="py-2.5 pr-3 font-mono tabular text-slate-300">d{result.depth}</td>
                      <td className="py-2.5 pr-3 font-mono tabular text-slate-300">{result.nodes.toLocaleString()}</td>
                      <td className="py-2.5 pr-3 font-mono tabular text-slate-300">{result.nps.toLocaleString()}</td>
                      <td className="py-2.5 pr-3 font-mono tabular text-slate-300">{result.score_cp}</td>
                      <td className="py-2.5 font-mono text-accent">{result.bestmove}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <Panel eyebrow="Promotion rule" title="Candidate pilots">
          {data.matches.length === 0 ? (
            <EmptyState title="No candidate match recorded" detail="A candidate is only promoted with saved games and a 95% score interval." />
          ) : (
            <ul className="space-y-3">
              {data.matches.map((match) => (
                <li key={match.movetime_ms} className="panel-inset p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-mono text-[13px] text-white">{match.movetime_ms} ms/move</p>
                    <span
                      className={`chip ${
                        match.candidate_accepted
                          ? "border-accent/25 bg-accent/10 text-accent"
                          : "border-danger/25 bg-danger/10 text-danger"
                      }`}
                    >
                      {match.candidate_accepted ? "Accepted" : "Rejected"}
                    </span>
                  </div>
                  <p className="mt-2 font-mono text-lg font-semibold text-slate-100">
                    {match.wins}-{match.draws}-{match.losses}
                  </p>
                  <p className="text-[11px] text-muted">
                    {match.games_completed} games · {(match.score_rate * 100).toFixed(1)}% score
                  </p>
                  {match.score_rate_wilson_95_interval ? (
                    <p className="mt-1 font-mono text-[10px] text-faint">
                      95% score interval {(match.score_rate_wilson_95_interval[0] * 100).toFixed(1)}–
                      {(match.score_rate_wilson_95_interval[1] * 100).toFixed(1)}%
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <Panel eyebrow="Outcomes" title="Candidate match outcomes">
        {data.matches.length === 0 ? (
          <EmptyState title="No recorded matches to chart" />
        ) : (
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.matches.map((match) => ({
                  timeControl: `${match.movetime_ms} ms`,
                  wins: match.wins,
                  draws: match.draws,
                  losses: match.losses,
                }))}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#1f2c35" />
                <XAxis dataKey="timeControl" stroke="#93a3ad" tickLine={false} fontSize={11} />
                <YAxis allowDecimals={false} stroke="#93a3ad" tickLine={false} fontSize={11} width={30} />
                <Tooltip contentStyle={chartTip} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="wins" name="Wins" stackId="results" fill="#5eead4" />
                <Bar dataKey="draws" name="Draws" stackId="results" fill="#41525c" />
                <Bar dataKey="losses" name="Losses" stackId="results" fill="#fb7185" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </Panel>
    </div>
  );
}

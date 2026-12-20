import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useApi } from "../api";
import { Loading, Notice, Panel, Pill, ProgressBar, SectionHeading, Stat } from "../components/ui";
import type { Overview, RatingTournament } from "../types";

interface ArenaManifest {
  run_id: string;
  status: string;
  total_games: number;
  games_completed: number;
  results: {
    nexus_wins: number;
    stockfish_wins: number;
    draws: number;
    nexus_score: number;
  };
  config?: { movetime_ms?: number; nexus?: string; stockfish?: string };
}

function wilson(points: number, games: number): [number, number] | null {
  if (games <= 0) return null;
  const z = 1.959963984540054;
  const p = points / games;
  const denom = 1 + (z * z) / games;
  const centre = (p + (z * z) / (2 * games)) / denom;
  const margin = (z * Math.sqrt((p * (1 - p)) / games + (z * z) / (4 * games * games))) / denom;
  return [Math.max(0, centre - margin), Math.min(1, centre + margin)];
}

function pct(value: number, digits = 1): string {
  return `${(value * 100).toFixed(digits)}%`;
}

export function OverviewSection() {
  const { data, error } = useApi<Overview>("/api/overview");
  const ratings = useApi<RatingTournament | null>("/api/ratings/current");
  const arena = useApi<ArenaManifest | null>("/api/arena/current");

  if (!data && error) {
    return <Notice tone="danger">The project API is not reachable. Start it with .\.venv\Scripts\python.exe scripts\dashboard_duel_v5.py.</Notice>;
  }
  if (!data) {
    return <Loading label="Loading project status…" />;
  }

  const run = ratings.data;
  const levels = run?.levels ?? [];
  const games = levels.reduce((sum, level) => sum + level.games_completed, 0);
  const wins = levels.reduce((sum, level) => sum + level.nexus_wins, 0);
  const draws = levels.reduce((sum, level) => sum + level.draws, 0);
  const losses = levels.reduce((sum, level) => sum + level.nexus_losses, 0);
  const points = wins + draws / 2;
  const score = games > 0 ? points / games : null;
  const interval = score !== null ? wilson(points, games) : null;
  const chartRows = levels.map((level) => ({
    name: String(level.opponent_elo),
    wins: level.nexus_wins,
    draws: level.draws,
    losses: level.nexus_losses,
  }));
  const arenaGames = arena.data?.games_completed ?? 0;
  const arenaResults = arena.data?.results;
  const arenaPoints = arenaResults ? arenaResults.nexus_score : 0;
  const arenaScore = arenaGames > 0 ? arenaPoints / arenaGames : null;
  const progress = Math.max(0, Math.min(100, data.progress_percent));
  const isV6 = (data.engine_version ?? "").startsWith("6");

  return (
    <div className="space-y-5">
      {/* Hero */}
      <section className="panel panel-glow grid-bg overflow-hidden">
        <div className="grid gap-6 p-5 sm:p-7 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:p-8">
          <div className="relative">
            <p className="eyebrow text-accent">{isV6 ? "V6 development laboratory" : "Independent engine research"}</p>
            <h1 className="mt-3 max-w-xl text-2xl font-semibold tracking-tight text-white sm:text-[32px] sm:leading-[1.15]">
              {isV6 ? "Play, inspect, and measure NEXUS." : "Chess intelligence, measured."}
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-muted">
              {isV6
                ? "NEXUS 6.0.0-dev is the active local engine. Handcrafted evaluation remains the playing default. NNUE stays optional until a trained net is accepted. Strength claims stay tied to saved runs and uncertainty intervals."
                : "NEXUS is a header-only C++ chess engine and local-first laboratory. Every claim on this dashboard is tied to a saved run, a fixed configuration, and an uncertainty interval."}
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-2">
              <span className="chip border-accent/25 bg-accent/10 text-accent">
                <span className="dot-live" /> v{data.engine_version ?? "—"}
              </span>
              <span className="chip">C++20 engine</span>
              <span className="chip">Handcrafted evaluation default</span>
              <span className="chip">NNUE optional, off</span>
              <span className="chip">Local workspace</span>
              {run?.status ? <Pill status={run.status} /> : null}
            </div>
            <div className="mt-6 flex flex-wrap gap-2">
              <a className="btn btn-primary" href="#analysis">
                Play against NEXUS
              </a>
              <a className="btn btn-ghost" href="#ratings">
                Inspect rating evidence
              </a>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 self-center">
            <Stat
              label={isV6 ? `V5 ${games}-game score` : `${games}-game score`}
              value={score === null ? "—" : pct(score, 2)}
              detail={
                games > 0 ? (
                  <>
                    {wins}-{draws}-{losses} W-D-L
                    {interval ? (
                      <>
                        <br />
                        Wilson 95%: {pct(interval[0], 1)}–{pct(interval[1], 1)}
                      </>
                    ) : null}
                  </>
                ) : (
                  "No completed rating series found."
                )
              }
              tone="accent"
            />
            <Stat
              label={isV6 ? "V5 full-strength arena" : "Full-strength arena"}
              value={arenaScore === null ? "—" : pct(arenaScore, 1)}
              detail={
                arenaResults
                  ? `${arenaResults.nexus_wins}-${arenaResults.draws}-${arenaResults.stockfish_wins} in ${arenaGames}/${arena.data?.total_games ?? 100} games · ${arena.data?.status ?? "unknown"}`
                  : "No arena run recorded."
              }
              tone={arenaScore !== null && arenaScore < 0.1 ? "danger" : "warn"}
            />
            <Stat
              label="Test verification"
              value={data.test_status === "passed" ? "Passed" : data.test_status === "failed" ? "Failed" : "Not run"}
              detail="CTest and API suites are recorded per run."
              tone={data.test_status === "passed" ? "accent" : "neutral"}
            />
            <Stat
              label="Current phase"
              value={isV6 ? "V6" : data.current_phase.id}
              detail={isV6 ? "Search, evaluation, and NNUE development" : data.current_phase.name}
              tone="cyan"
            />
          </div>
        </div>
      </section>

      {error ? <Notice tone="warn">The latest refresh failed: {error}</Notice> : null}
      {isV6 ? (
        <Notice tone="info">
          The live API still serves the V5 closure registry and its historical warnings. V6 identity is 6.0.0-dev, UseNNUE stays off, and no new Elo claim is shown here.
        </Notice>
      ) : null}

      {/* KPI row */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Panel bodyClassName="pt-4">
          <div className="flex items-end justify-between">
            <div>
              <p className="eyebrow">{isV6 ? "V5 task registry" : "Roadmap progress"}</p>
              <p className="stat-value mt-2 text-2xl font-semibold text-white">{data.progress_percent.toFixed(1)}%</p>
            </div>
            <span className="font-mono text-xs text-faint">
              {data.tasks_completed}/{data.tasks_total}
            </span>
          </div>
          <ProgressBar value={progress} className="mt-3" />
          <p className="mt-2 text-[11px] text-muted">
            {isV6
              ? "This registry records V5 closure. V6 work is tracked in the experiment log."
              : `${data.tasks_pending} tasks still open`}
          </p>
        </Panel>
        <Panel bodyClassName="pt-4">
          <p className="eyebrow">Recorded build</p>
          <div className="mt-2 flex items-center gap-2">
            <Pill status={data.build_status} />
          </div>
          <p className="mt-3 text-[11px] leading-4 text-muted">Windows GCC release preset · Ninja · C++20</p>
        </Panel>
        <Panel bodyClassName="pt-4">
          <p className="eyebrow">Independent series</p>
          <p className="stat-value mt-2 text-2xl font-semibold text-white">
            {run ? `${run.games_completed}/${run.settings.total_rated_games}` : "—"}
          </p>
          <p className="mt-2 text-[11px] leading-4 text-muted">
            {run
              ? `${run.settings.games_per_level} games × ${run.settings.opponent_elo_levels.length} Stockfish UCI_Elo levels`
              : "No Cute Chess run is registered."}
          </p>
        </Panel>
        <Panel bodyClassName="pt-4">
          <p className="eyebrow">Experiment warnings</p>
          <p className="stat-value mt-2 text-2xl font-semibold text-white">{data.warnings.length}</p>
          <p className="mt-2 text-[11px] leading-4 text-muted">
            {data.warnings.length ? data.warnings[0] : "No warnings recorded in the project status."}
          </p>
        </Panel>
      </div>

      <SectionHeading
        eyebrow="Evidence"
        title="Strength at a glance"
        description={isV6
          ? "Recorded V5 rating and arena series remain historical evidence. They are not a V6 strength claim."
          : "Score against strength-limited Stockfish is not a FIDE rating. The full-strength arena is the honest contrast."}
        action={<a className="btn btn-ghost" href="#performance">Performance detail</a>}
      />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Panel
          eyebrow="Cute Chess · 0.2 s/move"
          title="Results at each Stockfish UCI_Elo level"
          action={
            run ? (
              <span className="chip font-mono">
                {run.games_completed}/{run.settings.total_rated_games}
              </span>
            ) : null
          }
        >
          {chartRows.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted">
              {ratings.error ?? "No completed rating levels to chart."}
            </p>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={chartRows}
                  layout="vertical"
                  margin={{ top: 4, right: 12, bottom: 4, left: 4 }}
                  barCategoryGap={12}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#1f2c35" horizontal={false} />
                  <XAxis type="number" allowDecimals={false} stroke="#63757f" tickLine={false} fontSize={11} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    stroke="#93a3ad"
                    tickLine={false}
                    axisLine={false}
                    width={44}
                    fontSize={11}
                  />
                  <Tooltip
                    cursor={{ fill: "rgba(255,255,255,0.03)" }}
                    contentStyle={{ background: "#0f151b", border: "1px solid #22303a", borderRadius: 10, fontSize: 12 }}
                    labelStyle={{ color: "#e8eef2" }}
                    labelFormatter={(value) => `Stockfish UCI_Elo ${value}`}
                  />
                  <Bar dataKey="wins" name="NEXUS wins" stackId="a" fill="#5eead4" radius={[3, 0, 0, 3]} />
                  <Bar dataKey="draws" name="Draws" stackId="a" fill="#41525c" />
                  <Bar dataKey="losses" name="Losses" stackId="a" fill="#fb7185" radius={[0, 3, 3, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
          <p className="mt-3 text-[11px] leading-5 text-faint">
            Paired colours, one concurrent game. Aggregate score{" "}
            <span className="font-mono text-slate-300">{score === null ? "—" : pct(score, 2)}</span>. Termination
            fields must be audited before a formal claim.
          </p>
        </Panel>

        <div className="space-y-4">
          <Panel eyebrow="Next work" title="Current task">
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
          <Panel eyebrow="Research" title="Focus">
            <p className="text-[13px] leading-6 text-slate-300">
              {isV6
                ? "V6 work is on search correctness, evaluation, and a new NNUE net. UseNNUE stays off. Labeling and training stay local. Matches run only when requested."
                : (data.research_focus ?? "Not recorded.")}
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              <span className="chip">Evaluation</span>
              <span className="chip">Search</span>
              <span className="chip">NNUE</span>
              <span className="chip">Benchmarks</span>
            </div>
          </Panel>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Panel eyebrow="Just landed" title="Latest completed tasks">
          {data.latest_completed.length === 0 ? (
            <p className="text-sm text-muted">No completed tasks yet.</p>
          ) : (
            <ul className="divide-y divide-line-soft">
              {data.latest_completed.map((task) => (
                <li key={task.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="font-mono text-[10px] text-faint">{task.id}</p>
                    <p className="truncate text-[13px] text-slate-200">{task.name}</p>
                  </div>
                  <span className="shrink-0 font-mono text-[10px] text-faint">{task.completion_date ?? ""}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel eyebrow="Read before quoting" title="Interpretation guardrails">
          <ul className="space-y-2.5 text-[13px] leading-6 text-slate-300">
            <li className="flex gap-2.5">
              <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-accent" />
              UCI_Elo is a Stockfish strength-limiting control, not a certified external scale.
            </li>
            <li className="flex gap-2.5">
              <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-warn" />
              Short samples against strength-limited Stockfish are not an official rating.
            </li>
            <li className="flex gap-2.5">
              <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-info" />
              Candidate promotions require saved games, colour balance, and a Wilson interval.
            </li>
          </ul>
          <a className="mt-4 inline-flex text-xs font-medium text-accent hover:text-accent-strong" href="#docs">
            Read the handover →
          </a>
        </Panel>
      </div>

      {data.warnings.length > 0 ? <Notice tone="warn">{data.warnings.join(" ")}</Notice> : null}
    </div>
  );
}

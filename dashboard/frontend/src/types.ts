export type TaskStatus = "not_started" | "in_progress" | "blocked" | "testing" | "completed";

export interface Task {
  id: string;
  name: string;
  description: string;
  phase: string;
  status: TaskStatus;
  dependencies: string[];
  acceptance_criteria: string;
  source_files: string[];
  tests: string[];
  completion_date: string | null;
}

export interface Phase {
  id: string;
  name: string;
  description: string;
  dependencies: string[];
  completion_conditions: string;
  status: TaskStatus;
  tasks_total: number;
  tasks_completed: number;
  tasks_pending: number;
  tasks: Task[];
}

export interface Overview {
  project_name: string;
  engine_version: string | null;
  current_phase: { id: string; name: string; status: TaskStatus };
  research_focus: string | null;
  build_status: string;
  test_status: string;
  warnings: string[];
  current_task: Task | null;
  latest_completed: Task[];
  tasks_total: number;
  tasks_completed: number;
  tasks_pending: number;
  status_counts: Record<string, number>;
  progress_percent: number;
}

export interface StatField {
  available: boolean;
  value: string | number | null;
  reason: string;
}

export interface EngineStatus {
  name: string;
  version: string | null;
  running_search: boolean;
  executable: {
    found: boolean;
    path: string;
    exit_code: number | null;
    stdout: string | null;
    stderr: string | null;
  };
  statistics: Record<string, StatField>;
}

export interface PerformanceReport {
  measured: boolean;
  message: string;
  matches_played: number;
  nexus_elo: number | null;
  stockfish_elo: number | null;
  wins: number | null;
  draws: number | null;
  losses: number | null;
  nodes_per_second: number | null;
  average_search_depth: number | null;
  benchmarks: {
    profile: string;
    position: string;
    depth: number;
    nodes: number;
    nps: number;
    score_cp: number;
    bestmove: string;
  }[];
  matches: {
    movetime_ms: number;
    games_completed: number;
    wins: number;
    draws: number;
    losses: number;
    score_rate: number;
    score_rate_wilson_95_interval: [number, number] | null;
    candidate_accepted: boolean;
  }[];
}

export interface RatingLevel {
  opponent_elo: number;
  status: "pending" | "running" | "completed";
  games_completed: number;
  nexus_wins: number;
  draws: number;
  nexus_losses: number;
  nexus_white_games: number;
  nexus_black_games: number;
  time_forfeits: number;
  score_rate: number | null;
  estimated_elo: number | null;
  estimated_elo_95_interval: [number | null, number | null] | null;
  score_rate_wilson_95_interval: [number, number] | null;
  pgn: string;
}

export interface RatingTournament {
  run_id: string;
  status: "queued" | "running" | "stopping" | "stopped" | "completed" | "error";
  phase: string;
  created_at: string;
  updated_at: string;
  settings: {
    opponent_elo_levels: number[];
    games_per_level: number;
    total_rated_games: number;
    time_control: string;
    cutechess_time_margin_ms: number;
    concurrent_games: number;
    color_balance: string;
  };
  smoke_test: {
    status: "pending" | "passed";
    games_requested: number;
    games_completed: number;
    nexus_wins: number;
    draws: number;
    nexus_losses: number;
    pgn: string;
  };
  games_completed: number;
  current_opponent_elo: number | null;
  current_level_games_completed: number;
  levels: RatingLevel[];
  error: string | null;
}

export interface DatasetUsage {
  path: string;
  file_count: number;
  bytes: number;
}

export interface AiReport {
  implemented: boolean;
  message: string;
  training_status: string;
  training_loss: number | null;
  validation_loss: number | null;
  quantization_error_cp: number | null;
  self_play_games: number | null;
  candidate_status: string;
  model_versions: string[];
  architecture: string | null;
  datasets: { raw: DatasetUsage; processed: DatasetUsage };
}

export interface ToolInfo {
  available: boolean;
  version: string | null;
  detail: string | null;
}

export interface SystemReport {
  os: { name: string; machine: string };
  cpu: {
    model: string | null;
    physical_cores: number | null;
    logical_processors: number | null;
    max_clock_mhz: number | null;
  };
  gpu: {
    model: string | null;
    driver_version: string | null;
    reported_adapter_ram_bytes: number | null;
    memory_note: string;
    utilisation_percent: number | null;
    utilisation_note: string;
  };
  python: { version: string; executable: string };
  compiler: ToolInfo;
  cmake: ToolInfo;
  ninja: ToolInfo;
  node: ToolInfo;
  cpu_percent: number;
  memory: { total_bytes: number; used_bytes: number; available_bytes: number; percent: number };
  disk: { mount: string; total_bytes: number; used_bytes: number; free_bytes: number; percent: number };
}

export interface LiveSample {
  cpu_percent: number;
  memory: SystemReport["memory"];
  disk: SystemReport["disk"];
}

export interface RunStatus {
  status: string;
  message?: string;
  configuration?: string;
  generator?: string;
  compiler?: string;
  executable?: string;
  stdout?: string;
  passed?: number;
  failed?: number;
  timestamp?: string;
}

export interface ActivityReport {
  current_task: Task | null;
  latest_completed: Task[];
  entries: { timestamp: string; summary: string }[];
  status: { build: RunStatus; tests: RunStatus; warnings: string[]; errors: string[] };
  commits: { hash: string; date: string; subject: string }[];
}

export interface DocSummary {
  slug: string;
  title: string;
  group: string;
}

export const SECTIONS = [
  ["overview", "Overview"],
  ["analysis", "Chess Analysis"],
  ["comparison", "Engine Comparison"],
  ["versions", "Version vs Version"],
  ["stockfish", "Stockfish Benchmark"],
  ["ratings", "Elo Rating Tests"],
  ["arena", "Tournament Arena"],
  ["features", "Engine Features"],
  ["training", "Training Centre"],
  ["datasets", "Dataset Library"],
  ["performance", "Search Performance"],
  ["history", "Game History"],
  ["reports", "Reports"],
  ["settings", "Settings"],
] as const;

export type PrimarySectionId = (typeof SECTIONS)[number][0];
export type SectionId =
  | PrimarySectionId
  | "board"
  | "duel"
  | "engine"
  | "roadmap"
  | "activity"
  | "ai"
  | "system"
  | "docs";

export function isSection(value: string): value is SectionId {
  return (
    SECTIONS.some(([id]) => id === value) ||
    ["board", "arena", "duel", "engine", "roadmap", "activity", "ai", "system", "docs"].includes(value)
  );
}

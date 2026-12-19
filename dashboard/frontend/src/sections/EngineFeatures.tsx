import { useMemo, useState } from "react";
import { Panel, Pill, SectionHeading } from "../components/ui";

interface Feature {
  name: string;
  category: "Search" | "Evaluation" | "Data and Learning";
  status: "Implemented" | "In Development" | "Testing" | "Planned" | "Failed" | "Awaiting Integration";
  version: string;
  description: string;
  test: string;
  impact: string;
}

const features: Feature[] = [
  { name: "Alpha-beta pruning", category: "Search", status: "Implemented", version: "0.1.0", description: "Negamax alpha-beta search with iterative deepening.", test: "C++ search tests", impact: "Baseline" },
  { name: "PVS", category: "Search", status: "Implemented", version: "0.2.0", description: "Principal variation search for narrow later moves.", test: "Fixed-node benchmark", impact: "Node efficiency varies" },
  { name: "Iterative deepening", category: "Search", status: "Implemented", version: "0.1.0", description: "Progressive depth searches with time and node limits.", test: "C++/UCI tests", impact: "Time control support" },
  { name: "Transposition table", category: "Search", status: "Implemented", version: "0.1.0", description: "Zobrist-keyed exact and bound entries.", test: "Fixed-node benchmark", impact: "TT size affects throughput" },
  { name: "Quiescence search", category: "Search", status: "Implemented", version: "0.1.0", description: "Legal tactical search at horizon nodes.", test: "C++ search tests", impact: "Measured in pilots" },
  { name: "Null-move pruning", category: "Search", status: "Implemented", version: "0.2.0", description: "Experimental bounded null-search pruning.", test: "Fixed-node benchmark", impact: "Small benchmark gain" },
  { name: "Late Move Reductions", category: "Search", status: "Implemented", version: "0.2.0", description: "Reduced-depth search for later ordered moves.", test: "Fixed-node benchmark", impact: "Node efficiency varies" },
  { name: "Move ordering", category: "Search", status: "Implemented", version: "0.2.0", description: "TT, capture, killer, history, and MVV/LVA ordering.", test: "Fixed-node benchmark", impact: "Measured individually" },
  { name: "Handcrafted evaluation", category: "Evaluation", status: "Implemented", version: "0.1.0", description: "Material, PST, mobility, pawns, kings, and endgame terms.", test: "C++ and match pilots", impact: "Current champion" },
  { name: "NNUE", category: "Evaluation", status: "Testing", version: "0.2.0", description: "Optional quantized experimental scalar-value model.", test: "NNUE fixture tests", impact: "Rejected in candidate gate" },
  { name: "Stockfish teacher integration", category: "Data and Learning", status: "Awaiting Integration", version: "—", description: "Collect reproducible teacher analyses for future training.", test: "Not implemented", impact: "Unavailable" },
  { name: "Supervised learning", category: "Data and Learning", status: "Awaiting Integration", version: "—", description: "Train model targets only after a validated frontend milestone.", test: "Not implemented", impact: "Unavailable" },
  { name: "Self-play", category: "Data and Learning", status: "Testing", version: "0.2.0", description: "Bounded local candidate-match scripts.", test: "Recorded 20/50 ms pilots", impact: "No Elo claim" },
  { name: "Model versioning", category: "Data and Learning", status: "Implemented", version: "0.4.0-dev", description: "Content-addressed model registry with hashes, lineage, and a promotion gate.", test: "pytest model_registry", impact: "No production model promoted" },
];

export function EngineFeaturesSection() {
  const [category, setCategory] = useState("All");
  const [query, setQuery] = useState("");
  const shown = useMemo(() => features.filter((feature) =>
    (category === "All" || feature.category === category) &&
    feature.name.toLowerCase().includes(query.toLowerCase()),
  ), [category, query]);

  return (
    <div className="space-y-5">
      <SectionHeading eyebrow="Capability registry" title="Engine feature tracker" description="Status reflects actual V5 evidence. Planned work is never presented as implemented." />
      <div className="flex flex-wrap gap-2">
        {["All", "Search", "Evaluation", "Data and Learning"].map((item) => (
          <button key={item} type="button" className={category === item ? "btn btn-primary" : "btn btn-ghost"} onClick={() => setCategory(item)}>{item}</button>
        ))}
        <input className="field max-w-xs" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search features" />
      </div>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {shown.map((feature) => (
          <Panel
            key={feature.name}
            eyebrow={feature.category}
            title={feature.name}
            action={
              <Pill
                status={
                  feature.status === "Awaiting Integration"
                    ? "awaiting_integration"
                    : feature.status === "In Development"
                      ? "in_development"
                      : feature.status.toLowerCase()
                }
              />
            }
          >
            <p className="text-[12px] leading-5 text-muted">{feature.description}</p>
            <dl className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
              <div><dt className="text-faint">Introduced</dt><dd className="mt-1 font-mono text-slate-300">{feature.version}</dd></div>
              <div><dt className="text-faint">Test status</dt><dd className="mt-1 text-slate-300">{feature.test}</dd></div>
              <div className="col-span-2"><dt className="text-faint">Performance impact</dt><dd className="mt-1 text-slate-300">{feature.impact}</dd></div>
            </dl>
          </Panel>
        ))}
      </div>
    </div>
  );
}

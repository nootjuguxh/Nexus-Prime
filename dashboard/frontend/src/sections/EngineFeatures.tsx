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
  { name: "Iterative deepening", category: "Search", status: "Implemented", version: "0.1.0", description: "Progressive depth searches with time, depth, and node limits.", test: "C++/UCI tests", impact: "Time control support" },
  { name: "Transposition table", category: "Search", status: "Implemented", version: "0.1.0", description: "Zobrist-keyed exact and bound entries.", test: "Fixed-node benchmark", impact: "TT size affects throughput" },
  { name: "Quiescence search", category: "Search", status: "Implemented", version: "0.1.0", description: "Legal tactical search at horizon nodes.", test: "C++ search tests", impact: "Measured in pilots" },
  { name: "Null-move pruning", category: "Search", status: "Implemented", version: "0.2.0", description: "Bounded null-search pruning.", test: "Fixed-node benchmark", impact: "Kept in the playing baseline" },
  { name: "Late Move Reductions", category: "Search", status: "Implemented", version: "0.2.0", description: "Reduced-depth search for later ordered moves.", test: "Fixed-node benchmark", impact: "Node efficiency varies" },
  { name: "Move ordering", category: "Search", status: "Implemented", version: "0.2.0", description: "TT, capture, killer, history, and MVV/LVA ordering.", test: "Fixed-node benchmark", impact: "Measured individually" },
  { name: "History aging", category: "Search", status: "Testing", version: "6.0.0-dev", description: "History scores are halved at the start of each search. The change is uncommitted and has no accepted match result.", test: "CTest and node-count probes", impact: "No strength claim" },
  { name: "Node-limited deepening", category: "Search", status: "Testing", version: "6.0.0-dev", description: "go nodes N iterates to depth 64 unless a depth limit is also given.", test: "Startpos go nodes 80000", impact: "Search probe only" },
  { name: "Game-history repetition", category: "Search", status: "Failed", version: "6.0.0-dev", description: "UCI history draw detection was reverted after a flat 72-game sample.", test: "Aborted SPRT, then revert", impact: "Not in the playing baseline" },
  { name: "Soft/hard time management", category: "Search", status: "Failed", version: "6.0.0-dev", description: "Clock allocator was reverted after a flat 50-game cap.", test: "Capped match, then revert", impact: "Not in the playing baseline" },
  { name: "Staged move generation", category: "Search", status: "Failed", version: "6.0.0-dev", description: "TT-first staged generation was reverted after a 50-game sample that did not show a demonstrated gain.", test: "Capped match, then revert", impact: "Not in the playing baseline" },
  { name: "Handcrafted evaluation", category: "Evaluation", status: "Implemented", version: "0.1.0", description: "Material, PST, mobility, pawns, kings, and endgame terms. This remains the default evaluator.", test: "C++ tests and calibration", impact: "Playing default" },
  { name: "V5 TinyNNUE", category: "Evaluation", status: "Failed", version: "0.4.0-dev", description: "Inherited 768→32 net stays optional and lost the V6 A/B against handcrafted evaluation.", test: "100-game A/B", impact: "UseNNUE remains off" },
  { name: "V6 incremental NNUE", category: "Evaluation", status: "In Development", version: "6.0.0-dev", description: "NXNNUE02 (768→256)×2→1 loader, accumulator refresh, and optional UCI path. Default play stays on handcrafted evaluation.", test: "nnue CTest, node probes, and A/B matches", impact: "Pure NNUE rejected; hybrid opt-in" },
  { name: "Hybrid HCE + NNUE", category: "Evaluation", status: "Testing", version: "6.0.0-dev", description: "Opt-in NNUEWeight blends handcrafted and NNUE scores. Mixed net at weight 50 scored 8-3-9 (62.5%) over 20 games vs HCE, with 3 timeouts.", test: "10- and 20-game A/B screens", impact: "Opt-in; default stays HCE" },
  { name: "Stockfish teacher labels", category: "Data and Learning", status: "In Development", version: "6.0.0-dev", description: "UHO (20k nodes) and mixed PGN positions (1k nodes) are labelled locally with Stockfish for V6 training.", test: "500k UHO and 60k mixed labels", impact: "Training input, not a rating" },
  { name: "Supervised NNUE training", category: "Data and Learning", status: "Testing", version: "6.0.0-dev", description: "ai/train_nnue.py trains NXNNUE02 from JSONL labels and reports held-out quantized error. The 500k UHO and mixed 60k nets lost pure-NNUE A/B matches to HCE; hybrid blending is the current lead.", test: "Held-out MAE and A/B screens", impact: "No net accepted as default" },
  { name: "Self-play / matches", category: "Data and Learning", status: "Implemented", version: "0.2.0", description: "Local matches run only when requested. Automatic match loops are disabled.", test: "Saved PGNs when a match is asked for", impact: "No automatic Elo claim" },
  { name: "Model versioning", category: "Data and Learning", status: "Implemented", version: "0.4.0-dev", description: "Content-addressed model registry with hashes, lineage, and a promotion gate.", test: "pytest model_registry", impact: "No production NNUE promoted" },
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
      <SectionHeading eyebrow="Capability registry" title="Engine feature tracker" description="Status reflects current V6 evidence. Reverted experiments stay listed as failed, and planned work is never presented as implemented." />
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

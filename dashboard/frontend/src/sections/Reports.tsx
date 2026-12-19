import { SectionHeading, Panel, Notice, Stat } from "../components/ui";

export function ReportsSection() {
  return (
    <div className="space-y-5">
      <SectionHeading eyebrow="Report centre" title="Research Reports" description="Generate and review version, Elo, Stockfish, tournament, and benchmark reports." />
      <Notice tone="info">Report generation is prepared for backend integration. Existing source documents and saved experiment results remain available through Documentation and Game History.</Notice>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Version comparison" value="Prepared" />
        <Stat label="Elo testing" value="Prepared" />
        <Stat label="Stockfish benchmark" value="Prepared" />
        <Stat label="Tournament report" value="Prepared" />
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {[
          ["Version comparison report", "Select binaries, configuration, games, colour split, and confidence interval."],
          ["Elo rating report", "Keep six opponent groups separate and report performance rating definitions."],
          ["Stockfish benchmark report", "Record network, hardware, threads, hash, time control, and completion state."],
          ["Tournament report", "Include standings, termination reasons, PGNs, and final configuration."],
        ].map(([title, detail]) => (
          <Panel key={title} title={title} action={<button className="btn btn-ghost" disabled>Generate</button>}>
            <p className="text-[12px] leading-5 text-muted">{detail}</p>
          </Panel>
        ))}
      </div>
    </div>
  );
}

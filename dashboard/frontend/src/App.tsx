import { useCallback, useEffect, useState } from "react";
import { useApi } from "./api";
import { Shell } from "./components/Shell";
import { Notice } from "./components/ui";
import { AiSection } from "./sections/Ai";
import { ArenaSection } from "./sections/Arena";
import { BoardSection } from "./sections/Board";
import { DocsSection } from "./sections/Docs";
import { DuelSection } from "./sections/Duel";
import { EngineSection } from "./sections/Engine";
import { OverviewSection } from "./sections/Overview";
import { PerformanceSection } from "./sections/Performance";
import { RatingsSection } from "./sections/Ratings";
import { RoadmapSection } from "./sections/Roadmap";
import { SystemSection } from "./sections/System";
import { EngineFeaturesSection } from "./sections/EngineFeatures";
import { TrainingCentreSection } from "./sections/TrainingCentre";
import { DatasetLibrarySection } from "./sections/DatasetLibrary";
import { EngineComparisonSection } from "./sections/EngineComparison";
import { GameHistorySection } from "./sections/GameHistory";
import { ReportsSection } from "./sections/Reports";
import { SettingsSection } from "./sections/Settings";
import { isSection, type Overview, type SectionId } from "./types";

function initialSection(): SectionId {
  const hash = window.location.hash.replace("#", "");
  return isSection(hash) ? hash : "overview";
}

export function App() {
  const [section, setSection] = useState<SectionId>(initialSection);
  const overview = useApi<Overview>("/api/overview");

  useEffect(() => {
    function onHashChange() {
      const hash = window.location.hash.replace("#", "");
      if (isSection(hash)) setSection(hash);
    }
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  const choose = useCallback((next: SectionId) => {
    setSection(next);
    if (window.location.hash !== `#${next}`) window.location.hash = next;
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  return (
    <Shell section={section} onSection={choose} overview={overview.data}>
      {overview.error && !overview.data ? (
        <Notice tone="danger">
          The project API is not reachable. Start it with <code className="font-mono">.\.venv\Scripts\python.exe scripts\dashboard_duel_v5.py</code>.
        </Notice>
      ) : null}
      {section === "overview" ? <OverviewSection /> : null}
      {section === "analysis" || section === "board" ? <BoardSection /> : null}
      {section === "arena" || section === "stockfish" ? <ArenaSection /> : null}
      {section === "versions" || section === "duel" ? <DuelSection /> : null}
      {section === "comparison" ? <EngineComparisonSection /> : null}
      {section === "features" ? <EngineFeaturesSection /> : null}
      {section === "training" ? <TrainingCentreSection /> : null}
      {section === "datasets" ? <DatasetLibrarySection /> : null}
      {section === "history" || section === "activity" ? <GameHistorySection /> : null}
      {section === "reports" ? <ReportsSection /> : null}
      {section === "settings" ? <SettingsSection /> : null}
      {section === "engine" ? <EngineSection /> : null}
      {section === "roadmap" ? <RoadmapSection /> : null}
      {section === "performance" ? <PerformanceSection /> : null}
      {section === "ratings" ? <RatingsSection /> : null}
      {section === "ai" ? <AiSection /> : null}
      {section === "system" ? <SystemSection /> : null}
      {section === "docs" ? <DocsSection /> : null}
    </Shell>
  );
}

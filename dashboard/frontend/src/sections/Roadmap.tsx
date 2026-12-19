import { useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import { useApi } from "../api";
import {
  Loading,
  Notice,
  Panel,
  Pill,
  ProgressBar,
  SectionHeading,
} from "../components/ui";
import type { Phase } from "../types";

export function RoadmapSection() {
  const { data, error } = useApi<{ phases: Phase[] }>("/api/roadmap");
  const [open, setOpen] = useState<string | null>(null);
  const summary = useMemo(() => {
    const phases = data?.phases ?? [];
    const tasks = phases.reduce((sum, phase) => sum + phase.tasks_total, 0);
    const completed = phases.reduce((sum, phase) => sum + phase.tasks_completed, 0);
    return { phases: phases.length, tasks, completed, percent: tasks ? (100 * completed) / tasks : 0 };
  }, [data]);

  if (!data && error) return <Notice tone="danger">{error}</Notice>;
  if (!data) return <Loading label="Loading the roadmap…" />;

  const current = data.phases.find((phase) => phase.status === "in_progress" || phase.status === "testing");
  const shown = open ?? current?.id ?? data.phases[0]?.id;

  return (
    <div className="space-y-5">
      <SectionHeading
        eyebrow="Plan and state"
        title="Task registry"
        description={`${summary.phases} phases · ${summary.completed}/${summary.tasks} tasks complete. Every phase lists its acceptance and completion conditions.`}
        action={<span className="chip font-mono">{summary.percent.toFixed(1)}%</span>}
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <Panel bodyClassName="pt-4">
          <p className="eyebrow">Overall</p>
          <p className="stat-value mt-2 text-xl font-semibold text-white">{summary.percent.toFixed(1)}%</p>
          <ProgressBar value={summary.percent} className="mt-3" />
        </Panel>
        <Panel bodyClassName="pt-4">
          <p className="eyebrow">Completed</p>
          <p className="stat-value mt-2 text-xl font-semibold text-accent">{summary.completed}</p>
          <p className="mt-2 text-[11px] text-muted">of {summary.tasks} registered tasks</p>
        </Panel>
        <Panel bodyClassName="pt-4">
          <p className="eyebrow">Current focus</p>
          <p className="mt-2 text-sm font-semibold text-white">{current?.name ?? "No phase in progress"}</p>
          <p className="mt-1 text-[11px] text-muted">{current ? `Phase ${current.id}` : "Select a phase below."}</p>
        </Panel>
      </div>

      <div className="space-y-3">
        {data.phases.map((phase) => {
          const expanded = shown === phase.id;
          const width = phase.tasks_total ? (100 * phase.tasks_completed) / phase.tasks_total : 0;
          return (
            <Panel key={phase.id} flush>
              <button
                type="button"
                aria-expanded={expanded}
                className="w-full px-4 py-4 text-left sm:px-5"
                onClick={() => setOpen(expanded ? "" : phase.id)}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="eyebrow">Phase {phase.id}</p>
                    <h3 className="mt-1 text-base font-semibold text-white">{phase.name}</h3>
                  </div>
                  <div className="flex items-center gap-2">
                    <Pill status={phase.status} />
                    <ChevronDown
                      size={16}
                      className={`text-faint transition-transform ${expanded ? "rotate-180" : ""}`}
                    />
                  </div>
                </div>
                <p className="mt-2 text-[13px] leading-6 text-muted">{phase.description}</p>
                <div className="mt-3 flex items-center gap-3">
                  <ProgressBar value={width} className="flex-1" />
                  <span className="shrink-0 font-mono text-[10px] text-faint">
                    {phase.tasks_completed}/{phase.tasks_total}
                  </span>
                </div>
              </button>
              {expanded ? (
                <div className="border-t border-line-soft px-4 pb-4 pt-4 sm:px-5">
                  <div className="grid gap-2 text-[12px] leading-6 text-muted sm:grid-cols-2">
                    <p>
                      <span className="text-faint">Depends on phases: </span>
                      {phase.dependencies.length ? phase.dependencies.join(", ") : "None"}
                    </p>
                    <p>
                      <span className="text-faint">Done when: </span>
                      {phase.completion_conditions}
                    </p>
                  </div>
                  <ul className="mt-3 divide-y divide-line-soft">
                    {phase.tasks.map((task) => (
                      <li key={task.id} className="py-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-mono text-[10px] text-faint">{task.id}</p>
                            <p className="text-[13px] font-medium text-slate-200">{task.name}</p>
                          </div>
                          <Pill status={task.status} />
                        </div>
                        <p className="mt-1 text-[12px] leading-5 text-muted">{task.description}</p>
                        <p className="mt-1 text-[11px] leading-5 text-faint">
                          <span className="uppercase tracking-wide">Acceptance · </span>
                          {task.acceptance_criteria}
                        </p>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </Panel>
          );
        })}
      </div>
    </div>
  );
}

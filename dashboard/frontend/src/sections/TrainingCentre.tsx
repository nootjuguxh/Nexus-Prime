import { useState } from "react";
import { useApi } from "../api";
import { EmptyState, Notice, Panel, SectionHeading, Stat } from "../components/ui";

export function TrainingCentreSection() {
  const [teacher, setTeacher] = useState("Stockfish 19.0.2");
  const [model, setModel] = useState("—");
  const registry = useApi<{
    production_model: string | null;
    models: { model_id: string; status: string; accepted: boolean; production: boolean }[];
  }>("/api/models");
  const activeModel = registry.data?.production_model ?? "None";
  const modelCount = registry.data?.models.length ?? 0;
  return (
    <div className="space-y-5">
      <SectionHeading eyebrow="Future data pipeline" title="Training Centre" description="Frontend preparation for supervised learning, validation, and model promotion. No training is initiated from this page." action={<span className="chip border-warn/25 text-warn">Awaiting integration</span>} />
      <Notice tone="warn">Demonstration interface only. No training jobs, datasets, or model checkpoints are changed by these controls.</Notice>
      {registry.error ? <Notice tone="warn">Model registry unavailable: {registry.error}</Notice> : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Training status" value="Not started" />
        <Stat label="Active model" value={activeModel} detail={`${modelCount} registered`} />
        <Stat label="Validation metric" value="Unavailable" />
        <Stat label="Model registry" value={registry.data ? "Live" : registry.error ? "Unavailable" : "Loading"} tone={registry.data ? "accent" : "warn"} />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel eyebrow="Data collection" title="Teacher engine">
          <div className="space-y-3">
            <label><span className="field-label">Teacher engine</span><select className="field" value={teacher} onChange={(e) => setTeacher(e.target.value)}><option>Stockfish 19.0.2</option><option disabled>Leela Chess Zero</option><option disabled>Other engine</option></select></label>
            <div className="grid grid-cols-2 gap-3">
              <label><span className="field-label">MultiPV</span><input className="field" type="number" defaultValue={3} min={1} max={10} /></label>
              <label><span className="field-label">Analysis depth</span><input className="field" type="number" defaultValue={12} min={1} /></label>
            </div>
            <button className="btn btn-ghost" disabled>Collect teacher data</button>
          </div>
        </Panel>
        <Panel eyebrow="Experiment configuration" title="Training run">
          <div className="space-y-3">
            <label><span className="field-label">Model</span><select className="field" value={model} onChange={(e) => setModel(e.target.value)}><option>—</option></select></label>
            <div className="grid grid-cols-2 gap-3">
              <label><span className="field-label">Epoch limit</span><input className="field" type="number" defaultValue={12} /></label>
              <label><span className="field-label">Batch size</span><input className="field" type="number" defaultValue={256} /></label>
            </div>
            <button className="btn btn-primary" disabled>Create training run</button>
          </div>
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel eyebrow="Model registry" title="Managed models">
          {registry.error ? (
            <EmptyState title="Registry unavailable" detail={registry.error} />
          ) : registry.data ? (
            registry.data.models.length ? (
              <div className="space-y-2">
                {registry.data.models.map((model) => (
                  <div key={model.model_id} className="panel-inset p-3">
                    <p className="font-mono text-xs text-accent">{model.model_id}</p>
                    <p className="mt-1 text-[11px] text-muted">{model.status} · {model.accepted ? "Accepted" : "Not accepted"} · {model.production ? "Production" : "Not production"}</p>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState title="No candidate models registered" detail="The live registry is connected. No model is promoted or active." />
            )
          ) : (
            <EmptyState title="Loading model registry" />
          )}
        </Panel>
        <Panel eyebrow="Checkpoint history" title="Training runs"><EmptyState title="No training runs recorded" detail="Real run telemetry and validation charts will appear here after backend integration." /></Panel>
      </div>
    </div>
  );
}

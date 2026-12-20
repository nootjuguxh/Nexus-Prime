import { useApi, formatBytes } from "../api";
import { EmptyState, Notice, Panel, SectionHeading, Stat } from "../components/ui";
import type { AiReport } from "../types";

export function TrainingCentreSection() {
  const registry = useApi<{
    production_model: string | null;
    models: { model_id: string; status: string; accepted: boolean; production: boolean }[];
  }>("/api/models");
  const ai = useApi<AiReport>("/api/ai");
  const activeModel = registry.data?.production_model ?? "None";
  const modelCount = registry.data?.models.length ?? 0;
  const processed = ai.data?.datasets.processed;

  return (
    <div className="space-y-5">
      <SectionHeading
        eyebrow="V6 learning pipeline"
        title="Training Centre"
        description="Local NNUE labeling, training, and hybrid evaluation status. This page does not start jobs, promote models, or enable UseNNUE."
        action={<span className="chip border-accent/25 text-accent">UseNNUE off · hybrid opt-in</span>}
      />
      <Notice tone="info">
        Handcrafted evaluation remains the default. Hybrid HCE + NNUE is opt-in with NNUEWeight 0-100. Best provisional screen: mixed net at NNUEWeight=50 scored 8-3-9 (62.5%) over 20 games vs HCE, including 3 timeouts; pure NNUE lost 0-6-4. No default change yet.
      </Notice>
      {registry.error ? <Notice tone="warn">Model registry unavailable: {registry.error}</Notice> : null}
      {ai.error ? <Notice tone="warn">Dataset usage unavailable: {ai.error}</Notice> : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Default evaluator" value="Handcrafted" detail="UseNNUE false; hybrid opt-in" tone="accent" />
        <Stat label="Active production model" value={activeModel} detail={`${modelCount} registered`} />
        <Stat
          label="Processed data"
          value={processed ? `${processed.file_count} files` : ai.error ? "Unavailable" : "Loading"}
          detail={processed ? formatBytes(processed.bytes) : "datasets/processed"}
        />
        <Stat label="Model registry" value={registry.data ? "Live" : registry.error ? "Unavailable" : "Loading"} tone={registry.data ? "accent" : "warn"} />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel eyebrow="Architecture" title="V6 NNUE">
          <dl className="grid gap-3 text-[13px] sm:grid-cols-2">
            <div><dt className="text-faint">Format</dt><dd className="mt-1 font-mono text-slate-200">NXNNUE02</dd></div>
            <div><dt className="text-faint">Network</dt><dd className="mt-1 font-mono text-slate-200">(768→256)×2→1</dd></div>
            <div><dt className="text-faint">Labels</dt><dd className="mt-1 text-slate-200">Stockfish, side to move</dd></div>
            <div><dt className="text-faint">Decision</dt><dd className="mt-1 text-slate-200">HCE default; hybrid opt-in</dd></div>
            <div><dt className="text-faint">Hybrid option</dt><dd className="mt-1 text-slate-200">NNUEWeight 0-100, default 100</dd></div>
            <div><dt className="text-faint">500k UHO net</dt><dd className="mt-1 text-slate-200">MAE 53.24 cp; pure A/B 0-49-1</dd></div>
            <div><dt className="text-faint">Mixed 60k net</dt><dd className="mt-1 text-slate-200">MAE 143.67 cp; pure A/B 0-6-4</dd></div>
            <div><dt className="text-faint">Hybrid screen</dt><dd className="mt-1 text-slate-200">Mixed net, weight 50: A/B 8-3-9 (62.5%, provisional)</dd></div>
          </dl>
          <p className="mt-4 text-[12px] leading-5 text-muted">
            Static error is a training diagnostic, not a strength result. Pure NNUE nets were rejected, but blending the mixed net with handcrafted evaluation at NNUEWeight=50 scored 62.5% over 20 games with 3 timeouts, so it stays opt-in until a clean confirmation match.
          </p>
        </Panel>
        <Panel eyebrow="Local commands" title="Label and train">
          <div className="space-y-3 font-mono text-[11px] leading-5 text-slate-300">
            <p className="rounded-lg bg-[#10151a] p-3">.\.venv\Scripts\python.exe scripts\label_nnue_positions.py --source mixed --target 60000 --nodes 1000 --max-abs-sf 1500 --workers 3 --out datasets\processed\v6_nnue_labels_mixed.jsonl</p>
            <p className="rounded-lg bg-[#10151a] p-3">.\.venv\Scripts\python.exe ai\train_nnue.py --dataset datasets\processed\v6_nnue_labels_mixed.jsonl --dataset datasets\processed\v6_nnue_labels_uho20k.jsonl --dataset datasets\processed\v6_nnue_labels.jsonl --out ai\models\nexus_nnue_v6_mixed.bin --epochs 24 --lr 0.003 --min-lr-ratio 0.1</p>
            <p className="rounded-lg bg-[#10151a] p-3">setoption name EvalFile value ai/models/nexus_nnue_v6_mixed.bin<br />setoption name NNUEWeight value 50<br />setoption name UseNNUE value true</p>
          </div>
          <p className="mt-3 text-[12px] leading-5 text-muted">
            These commands are shown for the local workspace. The dashboard does not launch labeling or training.
          </p>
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
        <Panel eyebrow="Backend report" title="Training telemetry">
          {ai.data ? (
            <dl className="grid gap-3 text-[13px] sm:grid-cols-2">
              <div><dt className="text-faint">Backend status</dt><dd className="mt-1 text-slate-200">{ai.data.training_status}</dd></div>
              <div><dt className="text-faint">Backend message</dt><dd className="mt-1 text-slate-200">{ai.data.message}</dd></div>
              <div><dt className="text-faint">Architecture field</dt><dd className="mt-1 text-slate-200">{ai.data.architecture ?? "Not reported"}</dd></div>
              <div><dt className="text-faint">Candidate status</dt><dd className="mt-1 text-slate-200">{ai.data.candidate_status}</dd></div>
            </dl>
          ) : (
            <EmptyState title="Loading backend AI report" detail="The frozen dashboard backend still reports that its own training job has not been run." />
          )}
        </Panel>
      </div>
    </div>
  );
}

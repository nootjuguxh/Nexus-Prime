import { formatBytes, useApi } from "../api";
import {
  Loading,
  Notice,
  Panel,
  SectionHeading,
  Stat,
} from "../components/ui";
import type { AiReport } from "../types";

export function AiSection() {
  const { data, error } = useApi<AiReport>("/api/ai");
  if (!data && error) return <Notice tone="danger">{error}</Notice>;
  if (!data) return <Loading label="Loading the research record…" />;

  const fields: [string, string][] = [
    ["Training status", data.implemented ? data.training_status : "Not yet implemented"],
    ["Architecture", data.architecture ?? "Not yet implemented"],
    ["Training loss", data.training_loss === null ? "Not available" : String(data.training_loss)],
    ["Validation loss", data.validation_loss === null ? "Not available" : String(data.validation_loss)],
    ["Quantization error (cp)", data.quantization_error_cp === null ? "Not measured" : String(data.quantization_error_cp)],
    ["Self-play games", data.self_play_games === null ? "Not available" : String(data.self_play_games)],
    ["Candidate gate", data.candidate_status],
    ["Model versions", data.model_versions.length ? data.model_versions.join(", ") : "Not available"],
  ];

  return (
    <div className="space-y-5">
      <SectionHeading
        eyebrow="AI laboratory"
        title="Learned evaluation research"
        description="This page reports the persisted research record. A network is only promoted after it beats the handcrafted evaluation in a saved match."
      />
      <Notice tone={data.implemented ? "info" : "warn"}>{data.message}</Notice>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          label="Implemented"
          value={data.implemented ? "Yes" : "No"}
          detail={data.implemented ? "A model is registered." : "No learned evaluator is active."}
          tone={data.implemented ? "accent" : "warn"}
        />
        <Stat label="Architecture" value={data.architecture ?? "None"} detail="From the persisted training record." tone="cyan" />
        <Stat
          label="Validation loss"
          value={data.validation_loss === null ? "—" : String(data.validation_loss)}
          detail={data.quantization_error_cp === null ? "Quantization not measured." : `${data.quantization_error_cp} cp quantization error`}
        />
        <Stat label="Candidate gate" value={data.candidate_status} detail="Promotion requires a positive saved match." tone="info" />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <Panel eyebrow="Record" title="Training and validation">
          <dl className="divide-y divide-line-soft">
            {fields.map(([label, value]) => (
              <div key={label} className="grid gap-1 py-2.5 first:pt-0 last:pb-0 sm:grid-cols-[190px_minmax(0,1fr)]">
                <dt className="text-[11px] uppercase tracking-wide text-faint">{label}</dt>
                <dd className="text-[12px] leading-5 text-slate-300">{value}</dd>
              </div>
            ))}
          </dl>
        </Panel>

        <div className="grid gap-4">
          {(["raw", "processed"] as const).map((kind) => {
            const usage = data.datasets[kind];
            return (
              <Panel key={kind} eyebrow={`${kind} dataset`} title={kind === "raw" ? "Raw files" : "Processed files"}>
                <div className="flex items-end justify-between gap-3">
                  <p className="stat-value text-2xl font-semibold text-white">{usage.file_count.toLocaleString()}</p>
                  <span className="chip">{formatBytes(usage.bytes)}</span>
                </div>
                <p className="mt-2 break-all font-mono text-[10px] text-faint">{usage.path}</p>
              </Panel>
            );
          })}
        </div>
      </div>

      <div className="panel-inset px-4 py-3 text-[11px] leading-5 text-faint">
        AI coding-model performance, engine search strength, Stockfish benchmark results, and estimated Elo are
        distinct measurements. Do not combine them into a single claim.
      </div>
    </div>
  );
}

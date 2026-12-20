import { useEffect, useState } from "react";
import { Notice, Panel, SectionHeading } from "../components/ui";

const defaults = {
  theme: "Dark",
  boardStyle: "Charcoal",
  pieces: "Merida",
  movetime: "400",
  threads: "1",
  hash: "128",
  analysisDepth: "12",
};

export function SettingsSection() {
  const [values, setValues] = useState(defaults);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    const raw = localStorage.getItem("nexus-v6-settings") ?? localStorage.getItem("nexus-v4-settings");
    if (raw) {
      try { setValues({ ...defaults, ...(JSON.parse(raw) as Partial<typeof defaults>) }); } catch { /* Keep defaults. */ }
    }
  }, []);
  function save() { localStorage.setItem("nexus-v6-settings", JSON.stringify(values)); setSaved(true); }
  const set = (key: keyof typeof defaults, value: string) => setValues((current) => ({ ...current, [key]: value }));

  return (
    <div className="space-y-5">
      <SectionHeading eyebrow="Workspace preferences" title="Settings" description="Appearance and local engine defaults are saved in this browser. They do not change the running UCI engine." action={<button className="btn btn-primary" onClick={save}>Save settings</button>} />
      {saved ? <Notice tone="accent">Settings saved locally.</Notice> : null}
      <div className="grid gap-4 xl:grid-cols-2">
        <Panel eyebrow="Appearance" title="Interface">
          <div className="grid gap-3 sm:grid-cols-2">
            <label><span className="field-label">Theme</span><select className="field" value={values.theme} onChange={(e) => set("theme", e.target.value)}><option>Dark</option><option>High contrast</option></select></label>
            <label><span className="field-label">Board style</span><select className="field" value={values.boardStyle} onChange={(e) => set("boardStyle", e.target.value)}><option>Charcoal</option><option>Green</option><option>Walnut</option></select></label>
            <label><span className="field-label">Chess pieces</span><select className="field" value={values.pieces} onChange={(e) => set("pieces", e.target.value)}><option>Merida</option><option>Staunton</option></select></label>
          </div>
        </Panel>
        <Panel eyebrow="Engine defaults" title="Search">
          <div className="grid gap-3 sm:grid-cols-2">
            <label><span className="field-label">Default move time (ms)</span><input className="field" type="number" value={values.movetime} onChange={(e) => set("movetime", e.target.value)} /></label>
            <label><span className="field-label">Threads</span><input className="field" type="number" value={values.threads} onChange={(e) => set("threads", e.target.value)} /></label>
            <label><span className="field-label">Hash (MB)</span><input className="field" type="number" value={values.hash} onChange={(e) => set("hash", e.target.value)} /></label>
            <label><span className="field-label">Analysis depth</span><input className="field" type="number" value={values.analysisDepth} onChange={(e) => set("analysisDepth", e.target.value)} /></label>
          </div>
        </Panel>
        <Panel eyebrow="Benchmarks" title="Defaults"><p className="text-[12px] leading-5 text-muted">Colour balance, opening suite, and comparison configuration will be persisted after benchmark APIs are implemented.</p></Panel>
        <Panel eyebrow="Data" title="Storage"><p className="text-[12px] leading-5 text-muted">Only appearance and local preferences are stored in the browser. PGNs and experiment results remain in project folders.</p></Panel>
      </div>
    </div>
  );
}

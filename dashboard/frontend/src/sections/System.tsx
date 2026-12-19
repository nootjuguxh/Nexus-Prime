import { useEffect, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatBytes, formatPercent, useApi } from "../api";
import {
  Loading,
  Notice,
  Panel,
  ProgressBar,
  SectionHeading,
  Stat,
} from "../components/ui";
import type { LiveSample, SystemReport } from "../types";

interface Point {
  t: string;
  cpu: number;
  ram: number;
}

function toolLine(tool: { available: boolean; version: string | null; detail: string | null }): string {
  return tool.available ? (tool.version ?? "Available") : (tool.detail ?? "Unavailable");
}

const chartTip = {
  background: "#0f151b",
  border: "1px solid #22303a",
  borderRadius: 10,
  fontSize: 12,
};

export function SystemSection() {
  const { data, error } = useApi<SystemReport>("/api/system");
  const [live, setLive] = useState<LiveSample | null>(null);
  const [history, setHistory] = useState<Point[]>([]);
  const [socketError, setSocketError] = useState<string | null>(null);

  useEffect(() => {
    if (!data) return;
    setHistory((previous) => {
      const next = [
        ...previous,
        {
          t: new Date().toLocaleTimeString(),
          cpu: Number(data.cpu_percent.toFixed(1)),
          ram: Number(data.memory.percent.toFixed(1)),
        },
      ];
      return next.slice(-30);
    });
  }, [data]);

  useEffect(() => {
    let stopped = false;
    let socket: WebSocket | null = null;
    let timer = 0;
    const connect = () => {
      const protocol = window.location.protocol === "https:" ? "wss" : "ws";
      socket = new WebSocket(`${protocol}//${window.location.host}/ws/monitor`);
      socket.onopen = () => setSocketError(null);
      socket.onmessage = (event) => {
        const sample = JSON.parse(event.data) as LiveSample;
        setLive(sample);
        setHistory((previous) => {
          const next = [
            ...previous,
            {
              t: new Date().toLocaleTimeString(),
              cpu: Number(sample.cpu_percent.toFixed(1)),
              ram: Number(sample.memory.percent.toFixed(1)),
            },
          ];
          return next.slice(-30);
        });
      };
      socket.onerror = () => setSocketError("The live monitor socket is not connected. Falling back to polling.");
      socket.onclose = () => {
        if (!stopped) timer = window.setTimeout(connect, 2000);
      };
    };
    connect();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      socket?.close();
    };
  }, []);

  if (!data && error) return <Notice tone="danger">{error}</Notice>;
  if (!data) return <Loading label="Reading this computer…" />;

  const cpu = live?.cpu_percent ?? data.cpu_percent;
  const memory = live?.memory ?? data.memory;
  const disk = live?.disk ?? data.disk;

  return (
    <div className="space-y-5">
      <SectionHeading
        eyebrow="Platform"
        title="Hardware and toolchains"
        description={`${data.os.name} · ${data.os.machine}. Live samples stream over the local WebSocket monitor.`}
        action={<span className="chip"><span className="dot-live" /> {live ? "Live" : "Polling"}</span>}
      />
      {socketError ? <Notice tone="warn">{socketError}</Notice> : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Panel bodyClassName="pt-4">
          <p className="eyebrow">CPU</p>
          <p className="stat-value mt-2 text-2xl font-semibold text-accent">{formatPercent(cpu)}</p>
          <ProgressBar value={cpu} className="mt-3" />
          <p className="mt-2 truncate text-[11px] text-muted">{data.cpu.model ?? "Model unavailable"}</p>
          <p className="mt-0.5 text-[10px] text-faint">
            {data.cpu.physical_cores ?? "?"} cores · {data.cpu.logical_processors ?? "?"} threads
            {data.cpu.max_clock_mhz ? ` · ${data.cpu.max_clock_mhz} MHz` : ""}
          </p>
        </Panel>
        <Panel bodyClassName="pt-4">
          <p className="eyebrow">Memory</p>
          <p className="stat-value mt-2 text-2xl font-semibold text-cyan">{formatPercent(memory.percent)}</p>
          <ProgressBar value={memory.percent} tone="cyan" className="mt-3" />
          <p className="mt-2 text-[11px] text-muted">
            {formatBytes(memory.used_bytes)} used · {formatBytes(memory.total_bytes)} total
          </p>
          <p className="mt-0.5 text-[10px] text-faint">{formatBytes(memory.available_bytes)} available</p>
        </Panel>
        <Panel bodyClassName="pt-4">
          <p className="eyebrow">Disk {disk.mount}</p>
          <p className="stat-value mt-2 text-2xl font-semibold text-white">{formatPercent(disk.percent)}</p>
          <ProgressBar value={disk.percent} tone={disk.percent > 90 ? "danger" : "accent"} className="mt-3" />
          <p className="mt-2 text-[11px] text-muted">
            {formatBytes(disk.free_bytes)} free of {formatBytes(disk.total_bytes)}
          </p>
        </Panel>
        <Panel bodyClassName="pt-4">
          <p className="eyebrow">GPU</p>
          <p className="stat-value mt-2 text-2xl font-semibold text-white">
            {data.gpu.utilisation_percent === null ? "—" : formatPercent(data.gpu.utilisation_percent)}
          </p>
          <p className="mt-3 truncate text-[11px] text-muted">{data.gpu.model ?? "Unavailable"}</p>
          <p className="mt-0.5 text-[10px] leading-4 text-faint">{data.gpu.utilisation_note}</p>
        </Panel>
      </div>

      <Panel eyebrow="Last 30 samples" title="Live CPU and memory">
        {history.length < 2 ? (
          <p className="py-10 text-center text-sm text-muted">Waiting for live samples…</p>
        ) : (
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={history}>
                <CartesianGrid stroke="#1f2c35" strokeDasharray="3 3" />
                <XAxis dataKey="t" hide />
                <YAxis domain={[0, 100]} width={34} stroke="#63757f" fontSize={11} tickLine={false} />
                <Tooltip
                  contentStyle={chartTip}
                  labelStyle={{ color: "#e8eef2" }}
                  labelFormatter={(value) => `Time ${value}`}
                />
                <Line type="monotone" dataKey="cpu" name="CPU %" stroke="#5eead4" dot={false} strokeWidth={2} />
                <Line type="monotone" dataKey="ram" name="RAM %" stroke="#67e8f9" dot={false} strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </Panel>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Panel eyebrow="This machine" title="Toolchains">
          <dl className="divide-y divide-line-soft">
            {(
              [
                ["Operating system", data.os.name],
                ["Python", data.python.version],
                ["C++ compiler", toolLine(data.compiler)],
                ["CMake", toolLine(data.cmake)],
                ["Ninja", toolLine(data.ninja)],
                ["Node.js", toolLine(data.node)],
              ] as const
            ).map(([label, value]) => (
              <div key={label} className="grid gap-1 py-2.5 first:pt-0 last:pb-0 md:grid-cols-[170px_minmax(0,1fr)]">
                <dt className="text-[11px] uppercase tracking-wide text-faint">{label}</dt>
                <dd className="break-all font-mono text-[12px] text-slate-300">{value}</dd>
              </div>
            ))}
          </dl>
        </Panel>
        <Panel eyebrow="Graphics" title="GPU memory">
          <p className="stat-value text-lg font-semibold text-white">
            {data.gpu.reported_adapter_ram_bytes === null
              ? "Unavailable"
              : formatBytes(data.gpu.reported_adapter_ram_bytes)}
          </p>
          <p className="mt-2 text-[12px] leading-6 text-muted">{data.gpu.memory_note}</p>
          {data.gpu.driver_version ? (
            <p className="mt-2 font-mono text-[11px] text-faint">Driver {data.gpu.driver_version}</p>
          ) : null}
          <div className="mt-4 grid grid-cols-2 gap-3">
            <Stat label="GPU utilisation" value={data.gpu.utilisation_percent === null ? "—" : formatPercent(data.gpu.utilisation_percent)} />
            <Stat label="Python" value={data.python.version} detail={data.python.executable} />
          </div>
        </Panel>
      </div>
    </div>
  );
}

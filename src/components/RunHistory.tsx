"use client";

import { useMemo, useState } from "react";
import { displayDate } from "@/lib/client";
import type { ModelRecord, RunRecord } from "@/lib/types";

type Props = {
  runs: RunRecord[];
  models: ModelRecord[];
  selectedRunId: string;
  onSelectRun: (id: string) => void;
  onRetry: (id: string) => void;
  onCancel: (id: string) => void;
  busyRunId: string;
};

function StatusChip({ status }: { status: RunRecord["status"] }) {
  return <span className={`status-chip status-chip--${status}`}>{status}</span>;
}

export function RunHistory({ runs, models, selectedRunId, onSelectRun, onRetry, onCancel, busyRunId }: Props) {
  const [detailTab, setDetailTab] = useState<"logs" | "artifacts">("logs");
  const [artifactName, setArtifactName] = useState("");
  const selected = useMemo(() => runs.find((run) => run._id === selectedRunId) ?? runs[0], [runs, selectedRunId]);
  const artifact = selected?.artifacts.find((item) => item.name === (artifactName || selected.artifacts[0]?.name));
  const nameByKey = new Map(models.map((model) => [model.key, model.name]));

  return (
    <div className="run-history-layout">
      <section className="run-list-card">
        <div className="panel-heading">
          <div><div className="panel-kicker">Orchestration</div><h2>Run history</h2></div>
          <span className="history-total">{runs.length} recent</span>
        </div>
        {runs.length ? (
          <div className="run-list">
            {runs.map((run, index) => (
              <button
                key={run._id}
                className={`run-list-item${selected?._id === run._id ? " is-selected" : ""}`}
                onClick={() => onSelectRun(run._id)}
              >
                <span className={`run-list-status run-list-status--${run.status}`}>
                  {run.status === "success" ? "✓" : run.status === "running" || run.status === "queued" ? "◌" : run.status === "cancelled" ? "–" : "!"}
                </span>
                <span className="run-list-main">
                  <strong>{run.command} <span>#{runs.length - index}</span></strong>
                  <small>{run.jobKey ? run.jobKey.replaceAll("-", " ") : "Manual run"} · {run.environmentKey}</small>
                  <small>{displayDate(run.startedAt)}</small>
                </span>
                <StatusChip status={run.status} />
              </button>
            ))}
          </div>
        ) : (
          <div className="empty-panel">
            <div className="empty-icon">◷</div>
            <h3>No runs yet</h3>
            <p>Start a simulated build from Develop or run one of the project jobs.</p>
          </div>
        )}
      </section>

      <section className="run-detail-card">
        {selected ? (
          <>
            <div className="run-detail-heading">
              <div>
                <div className="panel-kicker">Run details · {selected.environmentKey} environment</div>
                <h2>{selected.command} <span className="run-id">#{selected._id.slice(-6)}</span></h2>
                <p>Started {displayDate(selected.startedAt)} · {selected.durationMs ? `${(selected.durationMs / 1000).toFixed(1)}s` : "In progress"} · Attempt {selected.attempt}</p>
              </div>
              <div className="run-actions">
                <StatusChip status={selected.status} />
                {["running", "queued"].includes(selected.status) ? (
                  <button className="button button--danger button--small" disabled={busyRunId === selected._id} onClick={() => onCancel(selected._id)}>
                    {busyRunId === selected._id ? "Cancelling…" : "Cancel run"}
                  </button>
                ) : (
                  <button className="button button--secondary button--small" disabled={busyRunId === selected._id} onClick={() => onRetry(selected._id)}>
                    {busyRunId === selected._id ? "Retrying…" : "↻ Retry"}
                  </button>
                )}
              </div>
            </div>
            <div className="run-metrics">
              <div><span>Models</span><strong>{selected.nodeResults?.length ?? 0}</strong><small>built in simulation</small></div>
              <div><span>Tests</span><strong>{selected.testResults?.length ?? 0}</strong><small>configured checks</small></div>
              <div><span>Environment</span><strong>{selected.environmentKey}</strong><small>local demo target</small></div>
            </div>
            <div className="run-models-row">
              <span>Selection</span>
              <div className="run-model-chips">
                {selected.selectedNodes.map((key) => <span key={key}>{nameByKey.get(key) ?? key}</span>)}
                {!selected.selectedNodes.length && <span className="text-muted">No models selected</span>}
              </div>
            </div>
            {selected.status === "success" && (
              <div className="result-table">
                <div className="result-table-header"><span>Resource</span><span>Result</span><span>Duration</span></div>
                {selected.nodeResults.map((item) => (
                  <div className="result-table-row" key={`model-${item.modelKey}`}>
                    <span><i className="resource-icon">◧</i>{nameByKey.get(item.modelKey) ?? item.modelKey}</span>
                    <strong className="result-pass">✓ {item.status}</strong><span>{item.durationMs} ms</span>
                  </div>
                ))}
                {selected.testResults.map((item) => (
                  <div className="result-table-row" key={item.testKey}>
                    <span><i className="resource-icon resource-icon--test">✓</i>{item.message.split(" — ")[0]}</span>
                    <strong className="result-pass">✓ {item.status}</strong><span>{item.durationMs} ms</span>
                  </div>
                ))}
                {!selected.nodeResults.length && !selected.testResults.length && <div className="result-empty">No resources were produced for this command.</div>}
              </div>
            )}
            <div className="run-output">
              <div className="output-tabs">
                <button className={detailTab === "logs" ? "is-active" : ""} onClick={() => setDetailTab("logs")}>Logs <span>{selected.logs.length}</span></button>
                <button className={detailTab === "artifacts" ? "is-active" : ""} onClick={() => setDetailTab("artifacts")}>Artifacts <span>{selected.artifacts.length}</span></button>
              </div>
              {detailTab === "logs" ? (
                <pre className="log-output" aria-label="Run logs">{selected.logs.length ? selected.logs.join("\n") : "Waiting for simulation output…"}</pre>
              ) : (
                <div className="artifact-browser">
                  {selected.artifacts.length ? (
                    <>
                      <div className="artifact-list">
                        {selected.artifacts.map((item) => (
                          <button key={item.name} className={artifact?.name === item.name ? "is-selected" : ""} onClick={() => setArtifactName(item.name)}>
                            <span>{item.format === "json" ? "{ }" : "≡"}</span><strong>{item.name}</strong><small>{item.path}</small>
                          </button>
                        ))}
                      </div>
                      <pre className="artifact-preview">{artifact?.content ?? "Choose an artifact to preview."}</pre>
                    </>
                  ) : <div className="empty-inline">Artifacts will appear when this simulated run completes.</div>}
                </div>
              )}
              <div className="simulation-footnote">All output is generated locally for demonstration. No dbt Core process or warehouse connection is used.</div>
            </div>
          </>
        ) : (
          <div className="empty-panel empty-panel--center">
            <div className="empty-icon">◷</div><h3>Select a run</h3><p>Choose a run from history to inspect results, logs, and artifacts.</p>
          </div>
        )}
      </section>
    </div>
  );
}

"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { DocsCatalog } from "@/components/DocsCatalog";
import { JobsBoard } from "@/components/JobsBoard";
import { LineageGraph } from "@/components/LineageGraph";
import { ModelEditor } from "@/components/ModelEditor";
import { RunHistory } from "@/components/RunHistory";
import { apiRequest, displayDate } from "@/lib/client";
import type { JobRecord, ModelRecord, ModelTestRecord, ProjectRecord, RunRecord } from "@/lib/types";

type View = "develop" | "jobs" | "runs" | "docs";
type RunCommand = "build" | "run" | "test";
type WorkspaceData = {
  project: ProjectRecord;
  models: ModelRecord[];
  tests: ModelTestRecord[];
  jobs: JobRecord[];
  runs: RunRecord[];
};

export function Workspace() {
  const [project, setProject] = useState<ProjectRecord | null>(null);
  const [models, setModels] = useState<ModelRecord[]>([]);
  const [tests, setTests] = useState<ModelTestRecord[]>([]);
  const [jobs, setJobs] = useState<JobRecord[]>([]);
  const [runs, setRuns] = useState<RunRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [view, setView] = useState<View>("develop");
  const [selectedModelKey, setSelectedModelKey] = useState("fct_orders");
  const [selectedRunId, setSelectedRunId] = useState("");
  const [environmentKey, setEnvironmentKey] = useState("dev");
  const [command, setCommand] = useState<RunCommand>("build");
  const [running, setRunning] = useState(false);
  const [busyRunId, setBusyRunId] = useState("");
  const [modelDialogOpen, setModelDialogOpen] = useState(false);
  const [modelName, setModelName] = useState("");
  const [modelDescription, setModelDescription] = useState("");
  const [modelSql, setModelSql] = useState("select 1 as example");
  const [modelColumnsText, setModelColumnsText] = useState("id, integer, Unique row identifier");
  const [modelMaterialization, setModelMaterialization] = useState<"view" | "table" | "incremental">("view");
  const [modelDependencies, setModelDependencies] = useState<string[]>([]);
  const [creatingModel, setCreatingModel] = useState(false);
  const [modelFormError, setModelFormError] = useState("");
  const [projectMenuOpen, setProjectMenuOpen] = useState(false);

  const refresh = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const data = await apiRequest<WorkspaceData>("/api/workspace", { cache: "no-store" });
      setProject(data.project);
      setModels(data.models);
      setTests(data.tests);
      setJobs(data.jobs);
      setRuns(data.runs);
      setSelectedModelKey((current) => data.models.some((model) => model.key === current)
        ? current
        : data.models[0]?.key ?? "");
      setSelectedRunId((current) => data.runs.some((run) => run._id === current)
        ? current
        : data.runs[0]?._id ?? "");
      setEnvironmentKey((current) => data.project.environments.some((environment) => environment.key === current)
        ? current
        : data.project.environments.find((environment) => environment.isDefault)?.key ?? "dev");
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The project workspace could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void refresh(), 0);
    return () => window.clearTimeout(timer);
  }, [refresh]);

  const hasActiveRun = runs.some((run) => run.status === "running" || run.status === "queued");
  useEffect(() => {
    if (!hasActiveRun) return;
    const timer = window.setInterval(() => void refresh(true), 850);
    return () => window.clearInterval(timer);
  }, [hasActiveRun, refresh]);

  const selectedModel = models.find((model) => model.key === selectedModelKey) ?? models[0];
  const selectedEnvironment = project?.environments.find((environment) => environment.key === environmentKey);
  const lastRun = runs[0];
  const enabledTests = tests.filter((test) => test.enabled);
  const modelsByGroup = useMemo(() => {
    const groups: Array<[string, string]> = [
      ["staging", "Staging"],
      ["intermediate", "Intermediate"],
      ["marts", "Marts"],
      ["custom", "My models"],
    ];
    return groups.map(([key, label]) => ({
      key,
      label,
      models: models.filter((model) => model.group === key),
    })).filter((group) => group.models.length);
  }, [models]);

  async function triggerRun(options?: { command?: RunCommand; selectedNodes?: string[]; jobKey?: string }) {
    const selectedCommand = options?.command ?? command;
    setRunning(true);
    setError("");
    try {
      const result = await apiRequest<{ run: RunRecord }>("/api/runs", {
        method: "POST",
        body: JSON.stringify({
          command: selectedCommand,
          environmentKey,
          selectedNodes: options?.selectedNodes ?? (selectedModel ? [selectedModel.key] : undefined),
          ...(options?.jobKey ? { jobKey: options.jobKey } : {}),
        }),
      });
      setSelectedRunId(result.run._id);
      setView("runs");
      await refresh(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not start this local simulation.");
    } finally {
      setRunning(false);
    }
  }

  async function runJob(jobKey: string) {
    const job = jobs.find((item) => item.key === jobKey);
    if (job) setEnvironmentKey(job.environmentKey);
    setRunning(true);
    setError("");
    try {
      const result = await apiRequest<{ run: RunRecord }>("/api/runs", {
        method: "POST",
        body: JSON.stringify({ jobKey }),
      });
      setSelectedRunId(result.run._id);
      setView("runs");
      await refresh(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not start this job simulation.");
    } finally {
      setRunning(false);
    }
  }

  async function cancelRun(id: string) {
    setBusyRunId(id);
    try {
      await apiRequest(`/api/runs/${id}/cancel`, { method: "POST" });
      await refresh(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not cancel this run.");
    } finally {
      setBusyRunId("");
    }
  }

  async function retryRun(id: string) {
    setBusyRunId(id);
    try {
      const result = await apiRequest<{ run: RunRecord }>(`/api/runs/${id}/retry`, { method: "POST" });
      setSelectedRunId(result.run._id);
      await refresh(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not retry this run.");
    } finally {
      setBusyRunId("");
    }
  }

  async function createModel(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreatingModel(true);
    setModelFormError("");
    try {
      const result = await apiRequest<{ model: ModelRecord }>("/api/models", {
        method: "POST",
        body: JSON.stringify({
          name: modelName,
          materialization: modelMaterialization,
          sqlText: modelSql,
          description: modelDescription,
          dependsOn: modelDependencies,
          columns: modelColumnsText.split("\n").map((line) => {
            const [name, dataType, ...description] = line.split(",").map((value) => value.trim());
            return { name, dataType, description: description.join(", ") };
          }).filter((column) => column.name),
        }),
      });
      await refresh(true);
      setSelectedModelKey(result.model.key);
      setModelDialogOpen(false);
      setView("develop");
      setModelName("");
      setModelDescription("");
      setModelSql("select 1 as example");
      setModelColumnsText("id, integer, Unique row identifier");
      setModelDependencies([]);
    } catch (reason) {
      setModelFormError(reason instanceof Error ? reason.message : "Could not create this model.");
    } finally {
      setCreatingModel(false);
    }
  }

  function openModel(key: string) {
    setSelectedModelKey(key);
    setView("develop");
  }

  function statusForModel(key: string) {
    for (const run of runs) {
      const result = run.nodeResults?.find((item) => item.modelKey === key);
      if (result) return result.status === "success" ? "success" : "error";
    }
    return "";
  }

  return (
    <div className="app-frame">
      <header className="topbar">
        <div className="topbar-brand">
          <div className="dbt-mark"><span>dbt</span></div>
          <span className="brand-divider" />
          <button className={`project-switcher${projectMenuOpen ? " is-open" : ""}`} onClick={() => setProjectMenuOpen((value) => !value)}>
            <span className="project-monogram">N</span>
            <span className="project-switcher-copy"><strong>{project?.name ?? "Analytics project"}</strong><small>Development workspace</small></span>
            <span className="chevron">⌄</span>
            {projectMenuOpen && (
              <span className="project-popover" onClick={(event) => event.stopPropagation()}>
                <strong>Projects</strong><span className="project-option"><i />{project?.name ?? "Northstar Analytics"}<small>Current project</small></span>
                <small className="popover-foot">Local demo project · {project?.repository ?? "northstar-labs/analytics"}</small>
              </span>
            )}
          </button>
        </div>
        <div className="topbar-center">
          <span className="environment-label">Environment</span>
          <label className="environment-select-wrap">
            <span className="environment-indicator" />
            <select value={environmentKey} onChange={(event) => setEnvironmentKey(event.target.value)} aria-label="Select demo environment">
              {(project?.environments ?? []).map((environment) => <option value={environment.key} key={environment.key}>{environment.name}</option>)}
            </select>
            <span className="chevron">⌄</span>
          </label>
          <span className="local-target-chip"><i /> local demo</span>
        </div>
        <div className="topbar-actions">
          <button className="topbar-icon" onClick={() => setView("docs")} aria-label="Open documentation">?</button>
          <span className="topbar-divider" />
          <span className="user-avatar" aria-label="Local demo user">AC</span>
        </div>
      </header>

      <div className="app-body">
        <aside className="sidebar">
          <div className="sidebar-project"><div className="project-monogram">N</div><div><strong>{project?.name ?? "Northstar Analytics"}</strong><small>Analytics project</small></div><button aria-label="Project menu" onClick={() => setProjectMenuOpen((value) => !value)}>···</button></div>
          <div className="sidebar-scroll">
            <div className="nav-section-label">Workspace</div>
            <button className={`sidebar-link${view === "develop" ? " is-active" : ""}`} onClick={() => setView("develop")}><span className="nav-icon">⌘</span>Develop<span className="nav-shortcut">⌘ 1</span></button>
            <button className={`sidebar-link${view === "jobs" ? " is-active" : ""}`} onClick={() => setView("jobs")}><span className="nav-icon">◷</span>Jobs</button>
            <button className={`sidebar-link${view === "runs" ? " is-active" : ""}`} onClick={() => setView("runs")}><span className="nav-icon">↗</span>Run history{runs.length > 0 && <span className="nav-counter">{runs.length}</span>}</button>
            <button className={`sidebar-link${view === "docs" ? " is-active" : ""}`} onClick={() => setView("docs")}><span className="nav-icon">▤</span>Documentation</button>
            <div className="project-tree-heading"><span>PROJECT</span><button aria-label="Add model" onClick={() => { setModelFormError(""); setModelDialogOpen(true); }}>＋</button></div>
            {modelsByGroup.map((group) => (
              <div className="tree-group" key={group.key}>
                <div className="tree-group-label"><span>⌄</span>{group.label}<small>{group.models.length}</small></div>
                {group.models.map((model) => (
                  <button
                    className={`tree-model${selectedModelKey === model.key && view === "develop" ? " is-selected" : ""}`}
                    key={model.key}
                    onClick={() => openModel(model.key)}
                    title={model.filePath}
                  >
                    <span className={`tree-model-icon tree-model-icon--${group.key}`}>◧</span>
                    <span>{model.name}</span>
                    {statusForModel(model.key) && <i className={`tree-status tree-status--${statusForModel(model.key)}`} />}
                  </button>
                ))}
              </div>
            ))}
          </div>
          <div className="sidebar-footer">
            <div className="dbt-version"><span className="version-badge">dbt</span><span>Core <strong>{project?.dbtVersion ?? "1.9"}</strong></span><i className="status-dot status-dot--green" /></div>
            <div className="connection-state">
              <span className={`connection-light${project ? "" : loading ? " connection-light--loading" : " connection-light--error"}`} />
              {project ? "Local MongoDB connected" : loading ? "Connecting to local MongoDB" : "MongoDB unavailable"}
            </div>
          </div>
        </aside>

        <main className="main-content">
          {loading && !project ? (
            <div className="loading-state"><div className="loading-spinner" /><strong>Opening your workspace…</strong><span>Connecting to the local demo project</span></div>
          ) : error && !project ? (
            <div className="error-state"><div className="error-state-icon">!</div><h1>Workspace unavailable</h1><p>{error}</p><button className="button button--primary" onClick={() => void refresh()}>Retry connection</button><small>Check that MongoDB is running and run <code>npm run seed</code>.</small></div>
          ) : project ? (
            <>
              {error && <div className="global-error" role="alert"><span>!</span>{error}<button onClick={() => setError("")}>Dismiss</button></div>}
              {view === "develop" && (
                <div className="develop-page">
                  <div className="page-title-row develop-title-row">
                    <div>
                      <div className="breadcrumbs"><span>{project.name}</span><b>/</b><strong>Develop</strong></div>
                      <div className="page-title-main"><div><div className="panel-kicker">Analytics engineering</div><h1>Develop</h1></div><p>Edit models, inspect lineage, and validate changes in a local demo environment.</p></div>
                    </div>
                    <div className="page-actions">
                      <button className="button button--secondary" onClick={() => { setModelFormError(""); setModelDialogOpen(true); }}>＋ New model</button>
                      <label className="command-select"><span>Command</span><select value={command} onChange={(event) => setCommand(event.target.value as RunCommand)}><option value="build">dbt build</option><option value="run">dbt run</option><option value="test">dbt test</option></select></label>
                      <button className="button button--primary run-primary" onClick={() => void triggerRun()} disabled={running || !selectedModel}>
                        {running ? <><span className="button-spinner" /> Starting…</> : <>▶ dbt {command}</>}
                      </button>
                    </div>
                  </div>
                  <div className="workspace-context-bar">
                    <span className="context-project"><span className="context-icon">▦</span>{project.repository}<span className="context-branch">main</span></span>
                    <span className="context-separator">/</span>
                    <span className="context-env"><i /> {selectedEnvironment?.name ?? "Development"} <span className="context-dot">·</span> {selectedEnvironment?.target ?? "local_demo"}</span>
                    <span className="context-spacer" />
                    <span className="models-count">{models.length} models</span>
                    <span className="context-separator">·</span>
                    <span className="models-count">{enabledTests.length} tests</span>
                    <button className="refresh-workspace" onClick={() => void refresh()} disabled={loading} aria-label="Refresh workspace">↻</button>
                  </div>
                  <div className="ide-grid">
                    {models.length ? (
                      <>
                        <LineageGraph models={models} selectedKey={selectedModelKey} onSelect={setSelectedModelKey} />
                        {selectedModel && <ModelEditor
                          key={selectedModel.key}
                          model={selectedModel}
                          models={models}
                          tests={tests}
                          onSaved={(updated) => setModels((current) => current.map((item) => item.key === updated.key ? updated : item))}
                          onTestsChanged={() => void refresh(true)}
                          onRunTest={(key) => void triggerRun({ command: "test", selectedNodes: [key] })}
                        />}
                      </>
                    ) : (
                      <div className="empty-panel empty-panel--wide"><h3>No models yet</h3><p>Create a model to start exploring the project graph.</p><button className="button button--primary" onClick={() => setModelDialogOpen(true)}>Create a model</button></div>
                    )}
                  </div>
                  <div className="develop-bottom-grid">
                    <section className="recent-run-card">
                      <div className="bottom-card-heading"><div><div className="panel-kicker">Latest activity</div><h2>Recent run</h2></div><button className="text-button" onClick={() => setView("runs")}>View history →</button></div>
                      {lastRun ? (
                        <button className="recent-run-row" onClick={() => { setSelectedRunId(lastRun._id); setView("runs"); }}>
                          <span className={`recent-run-icon recent-run-icon--${lastRun.status}`}>{lastRun.status === "success" ? "✓" : lastRun.status === "running" ? "◌" : lastRun.status === "cancelled" ? "–" : "!"}</span>
                          <span><strong>{lastRun.command} · {lastRun.environmentKey}</strong><small>{displayDate(lastRun.startedAt)} · {lastRun.selectedNodes.length} models</small></span>
                          <span className={`status-chip status-chip--${lastRun.status}`}>{lastRun.status}</span>
                          <span className="row-chevron">›</span>
                        </button>
                      ) : <div className="recent-empty">No runs yet. Start a simulated build to see status and artifacts here.</div>}
                    </section>
                    <section className="quality-card">
                      <div className="bottom-card-heading"><div><div className="panel-kicker">Project health</div><h2>Quality checks</h2></div><button className="text-button" onClick={() => { setView("develop"); setSelectedModelKey(selectedModel?.key ?? ""); }}>Review →</button></div>
                      <div className="quality-summary">
                        <div className="quality-ring"><span>{enabledTests.length}</span></div>
                        <div><strong>Tests configured</strong><span>{models.length} models across {modelsByGroup.length} layers</span><small><i className="status-dot status-dot--green" /> All checks are local demos</small></div>
                      </div>
                    </section>
                  </div>
                </div>
              )}
              {view === "jobs" && <JobsBoard jobs={jobs} models={models} project={project} onChanged={() => void refresh(true)} onRunJob={(key) => void runJob(key)} />}
              {view === "runs" && <div className="runs-page">
                <div className="page-title-row">
                  <div><div className="breadcrumbs"><span>{project.name}</span><b>/</b><strong>Orchestration</strong></div><div className="page-title-main"><div><div className="panel-kicker">Run history</div><h1>Runs</h1></div><p>Inspect simulated model builds, test results, logs, and artifacts.</p></div></div>
                  <button className="button button--primary" onClick={() => { setView("develop"); void triggerRun({ command: "build" }); }} disabled={running}>＋ New run</button>
                </div>
                {runs.length ? <RunHistory
                  runs={runs}
                  models={models}
                  selectedRunId={selectedRunId}
                  onSelectRun={setSelectedRunId}
                  onRetry={(id) => void retryRun(id)}
                  onCancel={(id) => void cancelRun(id)}
                  busyRunId={busyRunId}
                /> : <div className="empty-panel empty-panel--wide"><div className="empty-icon">◷</div><h3>No runs yet</h3><p>Run a seeded model or schedule from Develop to inspect its local simulation output.</p><button className="button button--primary" onClick={() => { setView("develop"); void triggerRun({ command: "build" }); }} disabled={running}>Run a demo build</button></div>}
              </div>}
              {view === "docs" && <DocsCatalog models={models} tests={tests} project={project} onOpenModel={openModel} />}
            </>
          ) : null}
          <footer className="workspace-footer"><span>dbt Cloud Reference</span><span>Fictional data · local-only simulation · no warehouse connection</span><span>v1.9.4-demo</span></footer>
        </main>
      </div>

      {modelDialogOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setModelDialogOpen(false); }}>
          <form className="modal-card model-modal" onSubmit={(event) => void createModel(event)}>
            <div className="modal-header"><div><div className="panel-kicker">Project editor</div><h2>Create a model</h2><p>Model SQL is stored as text and is never executed.</p></div><button type="button" className="icon-button" aria-label="Close dialog" onClick={() => setModelDialogOpen(false)}>×</button></div>
            <div className="form-row">
              <label>Model name<input value={modelName} onChange={(event) => setModelName(event.target.value)} placeholder="e.g. mart_customer_health" pattern="[A-Za-z_][A-Za-z0-9_]*" required minLength={2} maxLength={64} /></label>
              <label>Materialization<select value={modelMaterialization} onChange={(event) => setModelMaterialization(event.target.value as typeof modelMaterialization)}><option value="view">view</option><option value="table">table</option><option value="incremental">incremental</option></select></label>
            </div>
            <label>Description<input value={modelDescription} onChange={(event) => setModelDescription(event.target.value)} placeholder="What does this model represent?" maxLength={1000} /></label>
            <label>Upstream dependencies
              <select multiple value={modelDependencies} onChange={(event) => setModelDependencies(Array.from(event.target.selectedOptions, (option) => option.value))} className="dependency-select">
                {models.map((model) => <option key={model.key} value={model.key}>{model.name}</option>)}
              </select>
              <small className="field-hint">Use Ctrl/Cmd to select more than one. Cycles are rejected.</small>
            </label>
            <label>Columns<textarea value={modelColumnsText} onChange={(event) => setModelColumnsText(event.target.value)} placeholder="id, integer, Unique row identifier" maxLength={4000} /><small className="field-hint">One column per line: name, data type, description. These columns power docs and tests.</small></label>
            <label>SQL text<textarea className="model-sql-input" value={modelSql} onChange={(event) => setModelSql(event.target.value)} spellCheck={false} maxLength={20000} /></label>
            <div className="local-warning">New custom models are editable and documented, but simulated runs are restricted to the seeded demo models.</div>
            {modelFormError && <div className="form-error" role="alert">{modelFormError}</div>}
            <div className="modal-footer"><button type="button" className="button button--secondary" onClick={() => setModelDialogOpen(false)}>Cancel</button><button className="button button--primary" disabled={creatingModel}>{creatingModel ? "Creating…" : "Create model"}</button></div>
          </form>
        </div>
      )}
    </div>
  );
}

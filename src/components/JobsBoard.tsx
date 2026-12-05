"use client";

import { useMemo, useState } from "react";
import { apiRequest } from "@/lib/client";
import type { JobRecord, ModelRecord, ProjectRecord } from "@/lib/types";

type Props = {
  jobs: JobRecord[];
  models: ModelRecord[];
  project: ProjectRecord;
  onChanged: () => void;
  onRunJob: (jobKey: string) => void;
};

export function JobsBoard({ jobs, models, project, onChanged, onRunJob }: Props) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [name, setName] = useState("");
  const [command, setCommand] = useState<"build" | "run" | "test">("build");
  const [environmentKey, setEnvironmentKey] = useState("dev");
  const [selectedNodes, setSelectedNodes] = useState<string[]>(["mart_revenue", "mart_retention"]);
  const [scheduled, setScheduled] = useState(true);
  const [cron, setCron] = useState("0 6 * * 1-5");
  const [timezone, setTimezone] = useState("UTC");
  const [saving, setSaving] = useState(false);
  const [busyKey, setBusyKey] = useState("");
  const [error, setError] = useState("");
  const schedulableModels = useMemo(() => models.filter((model) => model.group !== "custom"), [models]);

  async function createJob(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await apiRequest("/api/jobs", {
        method: "POST",
        body: JSON.stringify({
          name,
          description: "Created in the local reference workspace.",
          command,
          environmentKey,
          selectedNodes,
          schedule: { enabled: scheduled, cron, timezone },
        }),
      });
      setName("");
      setDialogOpen(false);
      onChanged();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not create this job.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleSchedule(job: JobRecord) {
    setBusyKey(job.key);
    setError("");
    try {
      await apiRequest(`/api/jobs/${job.key}`, {
        method: "PATCH",
        body: JSON.stringify({ schedule: { ...job.schedule, enabled: !job.schedule.enabled } }),
      });
      onChanged();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not update this schedule.");
    } finally {
      setBusyKey("");
    }
  }

  return (
    <div className="jobs-page">
      <div className="page-title-row">
        <div>
          <div className="breadcrumbs"><span>{project.name}</span><b>/</b><strong>Orchestration</strong></div>
          <div className="page-title-main"><div><div className="panel-kicker">Schedule &amp; execute</div><h1>Jobs</h1></div><p>Automate local demo runs and keep a clear history of each simulated build.</p></div>
        </div>
        <button className="button button--primary" onClick={() => { setError(""); setDialogOpen(true); }}>＋ New job</button>
      </div>
      <div className="job-summary-strip">
        <div><span className="summary-icon summary-icon--green">◷</span><span><strong>{jobs.length}</strong><small>configured jobs</small></span></div>
        <div><span className="summary-icon summary-icon--blue">▦</span><span><strong>{jobs.filter((job) => job.schedule.enabled).length}</strong><small>active schedules</small></span></div>
        <div><span className="summary-icon summary-icon--amber">⌁</span><span><strong>Local demo</strong><small>execution target</small></span></div>
      </div>
      <div className="section-title-row"><div><h2>Project jobs</h2><p>Schedules are configuration only; no background warehouse jobs are created.</p></div><span className="schedule-label"><i /> Local scheduler</span></div>
      {error && !dialogOpen && <div className="notice-error" role="alert">{error}</div>}
      {jobs.length ? (
        <div className="jobs-grid">
          {jobs.map((job, index) => (
            <article className="job-card" key={job.key}>
              <div className="job-card-top">
                <span className={`job-icon job-icon--${index % 2 ? "blue" : "green"}`}>⌁</span>
                <div className="job-menu-wrap"><span className={`job-schedule-chip${job.schedule.enabled ? " is-active" : ""}`}><i />{job.schedule.enabled ? "Scheduled" : "Paused"}</span></div>
              </div>
              <h3>{job.name}</h3>
              <p>{job.description || "No description added."}</p>
              <div className="job-command-row"><span className="command-token">{job.command === "build" ? "dbt build" : `dbt ${job.command}`}</span><span className="env-token">{job.environmentKey}</span></div>
              <div className="job-schedule-detail">
                <span className="schedule-clock">◷</span>
                <span>{job.schedule.enabled ? job.schedule.cron : "No active schedule"}<small>{job.schedule.enabled ? job.schedule.timezone : "Manual runs only"}</small></span>
              </div>
              <div className="job-models">
                {job.selectedNodes.slice(0, 3).map((key) => <span key={key}>{models.find((model) => model.key === key)?.name ?? key}</span>)}
                {job.selectedNodes.length > 3 && <span className="more-models">+{job.selectedNodes.length - 3}</span>}
              </div>
              <div className="job-card-footer">
                <span>Last run <strong>{job.lastRunAt ? new Date(job.lastRunAt).toLocaleDateString() : "Never"}</strong></span>
                <button className="button button--primary button--small" disabled={busyKey === job.key} onClick={() => onRunJob(job.key)}>▶ Run now</button>
              </div>
              <button
                className="job-schedule-toggle"
                disabled={busyKey === job.key}
                onClick={() => void toggleSchedule(job)}
              >
                {busyKey === job.key ? "Saving schedule…" : job.schedule.enabled ? "Pause schedule" : "Enable schedule"}
              </button>
            </article>
          ))}
          <button className="new-job-card" onClick={() => setDialogOpen(true)}>
            <span>＋</span><strong>Create a job</strong><small>Configure a command, model selection, and schedule</small>
          </button>
        </div>
      ) : (
        <div className="empty-panel empty-panel--wide"><div className="empty-icon">◷</div><h3>No jobs configured</h3><p>Create a job to group a model selection and optional schedule.</p><button className="button button--primary" onClick={() => setDialogOpen(true)}>Create first job</button></div>
      )}
      <div className="job-safety-callout"><span>ⓘ</span><div><strong>Simulation environment</strong><p>Job runs create deterministic local status, logs, and artifacts. They do not execute SQL, contact a data warehouse, or trigger external services.</p></div></div>

      {dialogOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setDialogOpen(false); }}>
          <form className="modal-card job-modal" onSubmit={(event) => void createJob(event)}>
            <div className="modal-header"><div><div className="panel-kicker">Orchestration</div><h2>Configure a job</h2></div><button type="button" className="icon-button" aria-label="Close dialog" onClick={() => setDialogOpen(false)}>×</button></div>
            <label>Job name<input value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Morning revenue build" required minLength={2} maxLength={80} /></label>
            <div className="form-row">
              <label>Command<select value={command} onChange={(event) => setCommand(event.target.value as typeof command)}><option value="build">dbt build</option><option value="run">dbt run</option><option value="test">dbt test</option></select></label>
              <label>Environment<select value={environmentKey} onChange={(event) => setEnvironmentKey(event.target.value)}>{project.environments.map((environment) => <option key={environment.key} value={environment.key}>{environment.name} · local demo</option>)}</select></label>
            </div>
            <fieldset className="model-picker"><legend>Model selection <small>{selectedNodes.length} selected</small></legend>
              <div className="model-picker-list">
                {schedulableModels.map((model) => (
                  <label key={model.key}><input type="checkbox" checked={selectedNodes.includes(model.key)} onChange={(event) => setSelectedNodes((current) => event.target.checked
                    ? [...current, model.key]
                    : current.filter((key) => key !== model.key))} /><span><strong>{model.name}</strong><small>{model.filePath}</small></span></label>
                ))}
              </div>
            </fieldset>
            <div className="schedule-editor-head"><div><strong>Schedule</strong><small>Set a local schedule preview</small></div><button type="button" className={`test-toggle${scheduled ? " is-on" : ""}`} onClick={() => setScheduled((value) => !value)} aria-label="Toggle schedule"><i /></button></div>
            {scheduled && <div className="form-row"><label>Cron expression<input value={cron} onChange={(event) => setCron(event.target.value)} required /></label><label>Timezone<select value={timezone} onChange={(event) => setTimezone(event.target.value)}><option>UTC</option><option>America/Los_Angeles</option><option>America/New_York</option><option>Europe/London</option></select></label></div>}
            <div className="local-warning">This schedule is stored as demo configuration. It will not start background work.</div>
            {error && <div className="form-error" role="alert">{error}</div>}
            <div className="modal-footer"><button type="button" className="button button--secondary" onClick={() => setDialogOpen(false)}>Cancel</button><button className="button button--primary" disabled={saving || !selectedNodes.length}>{saving ? "Creating…" : "Create job"}</button></div>
          </form>
        </div>
      )}
    </div>
  );
}

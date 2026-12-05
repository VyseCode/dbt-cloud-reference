"use client";

import { useState } from "react";
import { apiRequest } from "@/lib/client";
import type { ModelRecord, ModelTestRecord } from "@/lib/types";

type Props = {
  model: ModelRecord;
  models: ModelRecord[];
  tests: ModelTestRecord[];
  onSaved: (model: ModelRecord) => void;
  onTestsChanged: () => void;
  onRunTest: (modelKey: string) => void;
};

type EditorTab = "code" | "tests" | "docs";

function testLabel(type: string) {
  return type.replaceAll("_", " ");
}

export function ModelEditor({ model, models, tests, onSaved, onTestsChanged, onRunTest }: Props) {
  const [tab, setTab] = useState<EditorTab>("code");
  const [name, setName] = useState(model.name);
  const [sqlText, setSqlText] = useState(model.sqlText);
  const [description, setDescription] = useState(model.description);
  const [columns, setColumns] = useState(model.columns);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [testType, setTestType] = useState<ModelTestRecord["testType"]>("not_null");
  const [testColumn, setTestColumn] = useState(model.columns[0]?.name ?? "");
  const [testConfig, setTestConfig] = useState("");
  const [addingTest, setAddingTest] = useState(false);

  async function saveModel(payload: Record<string, unknown>, message: string) {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const result = await apiRequest<{ model: ModelRecord }>(`/api/models/${model.key}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      onSaved(result.model);
      setNotice(message);
      window.setTimeout(() => setNotice(""), 2600);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save this model.");
    } finally {
      setSaving(false);
    }
  }

  async function submitTest(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAddingTest(true);
    setError("");
    try {
      let config: Record<string, unknown> = {};
      if (testType === "accepted_values") {
        config = { values: testConfig.split(",").map((value) => value.trim()).filter(Boolean) };
      } else if (testType === "relationships") {
        config = { to: testConfig.trim() };
      }
      await apiRequest(`/api/models/${model.key}/tests`, {
        method: "POST",
        body: JSON.stringify({ testType, columnName: testColumn, config, enabled: true }),
      });
      setTestConfig("");
      setNotice("Test added to this model.");
      onTestsChanged();
      window.setTimeout(() => setNotice(""), 2600);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not add this test.");
    } finally {
      setAddingTest(false);
    }
  }

  async function toggleTest(test: ModelTestRecord) {
    setError("");
    try {
      await apiRequest(`/api/tests/${test.key}`, {
        method: "PATCH",
        body: JSON.stringify({ enabled: !test.enabled }),
      });
      onTestsChanged();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not update this test.");
    }
  }

  async function removeTest(test: ModelTestRecord) {
    setError("");
    try {
      await apiRequest(`/api/tests/${test.key}`, { method: "DELETE" });
      onTestsChanged();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not remove this test.");
    }
  }

  const selectedTests = tests.filter((test) => test.modelKey === model.key);
  const canEdit = model.resourceType !== "source";

  return (
    <section className="editor-card" aria-label="Model editor">
      <div className="editor-filebar">
        <div className="filecrumb">
          <span className="file-icon">⌘</span>
          <span className="file-path">{model.filePath}</span>
          {model.group === "custom" && <span className="new-model-chip">NEW</span>}
        </div>
        <div className="file-actions">
          {notice && <span className="save-notice">{notice}</span>}
          {tab === "code" && (
            <button
              className="button button--primary button--small"
              onClick={() => void saveModel({ name, sqlText }, "Model saved")}
              disabled={saving || !canEdit}
            >
              {saving ? "Saving…" : "Save"}
            </button>
          )}
          {tab === "docs" && (
            <button
              className="button button--primary button--small"
              onClick={() => void saveModel({ description, columns }, "Documentation saved")}
              disabled={saving || !canEdit}
            >
              {saving ? "Saving…" : "Save docs"}
            </button>
          )}
        </div>
      </div>
      <div className="editor-tabs" role="tablist" aria-label="Model workspace tabs">
        {([
          ["code", "SQL", "⌘"],
          ["tests", "Tests", "✓"],
          ["docs", "Docs", "▤"],
        ] as const).map(([key, label, icon]) => (
          <button
            key={key}
            role="tab"
            aria-selected={tab === key}
            className={`editor-tab${tab === key ? " is-active" : ""}`}
            onClick={() => setTab(key)}
          >
            <span>{icon}</span>{label}
            {key === "tests" && <b className="tab-count">{selectedTests.length}</b>}
          </button>
        ))}
        <span className="editor-tab-spacer" />
        <span className="editor-readonly">SQL is stored as text · never executed</span>
      </div>

      {tab === "code" && (
        <div className="code-workbench">
          <div className="code-toolbar">
            <label className="model-name-input">
              <span>Model</span>
              <input value={name} onChange={(event) => setName(event.target.value)} disabled={!canEdit} aria-label="Model name" />
            </label>
            <span className="materialization-chip">{model.materialization}</span>
            <button className="text-button run-test-link" onClick={() => onRunTest(model.key)}>Run tests</button>
          </div>
          <div className="code-editor">
            <div className="line-numbers" aria-hidden="true">
              {Array.from({ length: Math.max(12, sqlText.split("\n").length) }, (_, index) => <span key={index}>{index + 1}</span>)}
            </div>
            <textarea
              aria-label={`SQL editor for ${model.name}`}
              spellCheck={false}
              value={sqlText}
              onChange={(event) => setSqlText(event.target.value)}
              disabled={!canEdit}
            />
          </div>
          <div className="editor-statusbar">
            <span><i className="status-dot status-dot--green" /> {canEdit ? "Ready" : "Read only source"}</span>
            <span>SQL · UTF-8</span>
            <span>Ln {sqlText.split("\n").length}, Col 1</span>
          </div>
        </div>
      )}

      {tab === "tests" && (
        <div className="tests-workbench">
          <div className="subpanel-heading">
            <div>
              <h3>Model tests</h3>
              <p>Tests are validated and reported as local simulations.</p>
            </div>
            <button className="button button--secondary button--small" onClick={() => onRunTest(model.key)}>Run tests</button>
          </div>
          {selectedTests.length ? (
            <div className="test-list">
              {selectedTests.map((test) => (
                <div className={`test-row${test.enabled ? "" : " test-row--disabled"}`} key={test.key}>
                  <span className="test-status-icon">{test.enabled ? "✓" : "○"}</span>
                  <div className="test-row-copy">
                    <strong>{testLabel(test.testType)} <code>{test.columnName}</code></strong>
                    <span>{test.testType === "accepted_values" && Array.isArray(test.config.values)
                      ? `Allowed: ${(test.config.values as string[]).join(", ")}`
                      : test.testType === "relationships" ? `References ${String(test.config.to ?? "")}` : "Generic data quality assertion"}</span>
                  </div>
                  <button className={`test-toggle${test.enabled ? " is-on" : ""}`} onClick={() => void toggleTest(test)} aria-label={`${test.enabled ? "Disable" : "Enable"} ${test.testType} test`}><i /></button>
                  <button className="icon-button test-delete" onClick={() => void removeTest(test)} aria-label={`Delete ${test.testType} test`}>×</button>
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-inline"><span className="empty-symbol">✓</span><strong>No tests defined</strong><span>Add a generic data quality test below.</span></div>
          )}
          {canEdit && (
            <form className="add-test-form" onSubmit={(event) => void submitTest(event)}>
              <div className="form-row">
                <label>Test type
                  <select value={testType} onChange={(event) => setTestType(event.target.value as ModelTestRecord["testType"])}>
                    <option value="not_null">not_null</option>
                    <option value="unique">unique</option>
                    <option value="accepted_values">accepted_values</option>
                    <option value="relationships">relationships</option>
                  </select>
                </label>
                <label>Column
                  <select value={testColumn} onChange={(event) => setTestColumn(event.target.value)} required>
                    {model.columns.map((column) => <option key={column.name} value={column.name}>{column.name}</option>)}
                  </select>
                </label>
              </div>
              {(testType === "accepted_values" || testType === "relationships") && (
                <label>{testType === "accepted_values" ? "Accepted values (comma-separated)" : "Relationship target (model.column)"}
                  {testType === "relationships" ? (
                    <select value={testConfig} onChange={(event) => setTestConfig(event.target.value)} required>
                      <option value="">Choose a target column</option>
                      {models.flatMap((candidate) => candidate.columns.map((column) => (
                        <option key={`${candidate.key}.${column.name}`} value={`${candidate.key}.${column.name}`}>
                          {candidate.name}.{column.name}
                        </option>
                      )))}
                    </select>
                  ) : (
                    <input value={testConfig} onChange={(event) => setTestConfig(event.target.value)} placeholder="complete, pending, refunded" required />
                  )}
                </label>
              )}
              {error && <div className="form-error" role="alert">{error}</div>}
              <button className="button button--secondary add-test-button" disabled={addingTest || !model.columns.length}>
                {addingTest ? "Adding…" : "+ Add test"}
              </button>
            </form>
          )}
          {!canEdit && <div className="readonly-note">Source tests are managed in project configuration.</div>}
        </div>
      )}

      {tab === "docs" && (
        <div className="docs-workbench">
          <div className="docs-preview-top">
            <div className="docs-type"><span className="docs-type-icon">▤</span><span>Model documentation</span></div>
            <span className="docs-owner">Owner · Analytics engineering</span>
          </div>
          <label className="docs-field-label">Model description
            <textarea
              className="docs-description-input"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Describe what this model represents…"
              disabled={!canEdit}
            />
          </label>
          <div className="columns-heading-row">
            <div className="columns-heading"><span>Column</span><span>Type</span><span>Description</span><span /></div>
            {canEdit && <button className="add-column-button" onClick={() => setColumns((current) => [
              ...current,
              { name: `new_column_${current.length + 1}`, dataType: "varchar", description: "" },
            ])}>＋ Column</button>}
          </div>
          <div className="docs-columns">
            {columns.map((column, index) => (
              <div className="docs-column-row" key={`${column.name}-${index}`}>
                <input
                  className="docs-column-name"
                  value={column.name}
                  onChange={(event) => setColumns((current) => current.map((item, itemIndex) => itemIndex === index
                    ? { ...item, name: event.target.value }
                    : item))}
                  aria-label={`Column name ${index + 1}`}
                  disabled={!canEdit}
                />
                <input
                  className="docs-column-type"
                  value={column.dataType}
                  onChange={(event) => setColumns((current) => current.map((item, itemIndex) => itemIndex === index
                    ? { ...item, dataType: event.target.value }
                    : item))}
                  aria-label={`Column type ${index + 1}`}
                  disabled={!canEdit}
                />
                <input
                  className="docs-column-description"
                  value={column.description}
                  onChange={(event) => setColumns((current) => current.map((item, itemIndex) => itemIndex === index
                    ? { ...item, description: event.target.value }
                    : item))}
                  placeholder="Add a column description"
                  aria-label={`Column description ${index + 1}`}
                  disabled={!canEdit}
                />
                {canEdit && <button className="icon-button remove-column-button" onClick={() => setColumns((current) => current.filter((_, itemIndex) => itemIndex !== index))} aria-label={`Remove column ${column.name}`}>×</button>}
              </div>
            ))}
            {!columns.length && <div className="empty-inline">No documented columns yet.</div>}
          </div>
          <div className="docs-preview-note"><span>ⓘ</span> Documentation is stored with this model in the local project catalog.</div>
        </div>
      )}
      {error && tab !== "tests" && <div className="editor-error" role="alert">{error}</div>}
    </section>
  );
}

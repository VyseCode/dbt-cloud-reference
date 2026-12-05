"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ModelRecord, ModelTestRecord, ProjectRecord } from "@/lib/types";

type Props = {
  models: ModelRecord[];
  tests: ModelTestRecord[];
  project: ProjectRecord;
  onOpenModel: (key: string) => void;
};

export function DocsCatalog({ models, tests, project, onOpenModel }: Props) {
  const [query, setQuery] = useState("");
  const [selectedKey, setSelectedKey] = useState(models[0]?.key ?? "");
  const searchRef = useRef<HTMLInputElement>(null);
  const selected = models.find((model) => model.key === selectedKey) ?? models[0];
  const filtered = useMemo(() => models.filter((model) => (
    `${model.name} ${model.filePath} ${model.description} ${model.group}`.toLowerCase().includes(query.toLowerCase())
  )), [models, query]);
  const selectedTests = tests.filter((test) => test.modelKey === selected?.key);

  useEffect(() => {
    const focusSearch = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", focusSearch);
    return () => window.removeEventListener("keydown", focusSearch);
  }, []);

  return (
    <div className="catalog-page">
      <div className="page-title-row">
        <div>
          <div className="breadcrumbs"><span>{project.name}</span><b>/</b><strong>Catalog</strong></div>
          <div className="page-title-main"><div><div className="panel-kicker">Discover &amp; document</div><h1>Documentation</h1></div><p>Browse model descriptions, columns, tests, and upstream lineage in the project catalog.</p></div>
        </div>
        <div className="catalog-count"><strong>{models.length}</strong><span>models documented</span></div>
      </div>
      <div className="catalog-layout">
        <section className="catalog-table-card">
          <div className="catalog-table-toolbar">
            <div className="search-field"><span>⌕</span><input ref={searchRef} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search models and descriptions" aria-label="Search model catalog" /><kbd>⌘ K</kbd></div>
            <span className="table-count">{filtered.length} models</span>
          </div>
          <div className="catalog-table">
            <div className="catalog-table-head"><span>Model</span><span>Description</span><span>Tests</span></div>
            {filtered.map((model) => (
              <button key={model.key} className={`catalog-model-row${selected?.key === model.key ? " is-selected" : ""}`} onClick={() => setSelectedKey(model.key)}>
                <span className="catalog-model-cell"><i className={`model-mini-icon model-mini-icon--${model.group}`}>▦</i><span><strong>{model.name}</strong><small>{model.filePath}</small></span></span>
                <span className="catalog-description-cell">{model.description || <em>No description added</em>}</span>
                <span className="catalog-tests-cell"><i className="status-dot status-dot--green" />{tests.filter((test) => test.modelKey === model.key && test.enabled).length}</span>
              </button>
            ))}
            {!filtered.length && <div className="empty-inline">No models match “{query}”.</div>}
          </div>
        </section>
        {selected ? (
          <aside className="catalog-detail-card">
            <div className="catalog-detail-top">
              <span className="catalog-detail-icon">▦</span>
              <div><div className="panel-kicker">Model · {selected.group}</div><h2>{selected.name}</h2><p>{selected.filePath}</p></div>
              <button className="button button--secondary button--small" onClick={() => onOpenModel(selected.key)}>Open model</button>
            </div>
            <div className="catalog-description-block"><div className="detail-label">Description</div><p>{selected.description || "This model does not have a description yet."}</p></div>
            <div className="catalog-meta-grid"><div><span>Materialization</span><strong>{selected.materialization}</strong></div><div><span>Owner</span><strong>{selected.owner}</strong></div><div><span>Columns</span><strong>{selected.columns.length}</strong></div><div><span>Tests</span><strong>{selectedTests.filter((test) => test.enabled).length} active</strong></div></div>
            <div className="catalog-columns">
              <div className="detail-section-title"><h3>Columns</h3><span>{selected.columns.length}</span></div>
              {selected.columns.map((column) => (
                <div className="catalog-column-item" key={column.name}><div><code>{column.name}</code><span>{column.dataType}</span></div><p>{column.description || "No description"}</p></div>
              ))}
              {!selected.columns.length && <div className="empty-inline">No columns documented yet.</div>}
            </div>
            <div className="catalog-lineage">
              <div className="detail-section-title"><h3>Lineage</h3><span>upstream</span></div>
              <div className="lineage-ref-list">{selected.dependsOn.length ? selected.dependsOn.map((key) => (
                <button key={key} onClick={() => setSelectedKey(key)}><span className="lineage-arrow">↖</span><span>{models.find((model) => model.key === key)?.name ?? key}</span></button>
              )) : <span className="text-muted">No upstream dependencies</span>}</div>
              <div className="lineage-downstream">
                <span>Downstream</span>
                {models.filter((model) => model.dependsOn.includes(selected.key)).map((model) => <button key={model.key} onClick={() => setSelectedKey(model.key)}>{model.name}</button>)}
                {!models.some((model) => model.dependsOn.includes(selected.key)) && <small>None</small>}
              </div>
            </div>
          </aside>
        ) : (
          <div className="empty-panel"><h3>Catalog is empty</h3><p>Seed the local demo project to browse its models.</p></div>
        )}
      </div>
    </div>
  );
}

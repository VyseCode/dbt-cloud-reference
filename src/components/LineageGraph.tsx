"use client";

import { useMemo, useState } from "react";

export type GraphModel = {
  key: string;
  name: string;
  group: string;
  materialization: string;
  filePath: string;
  dependsOn: string[];
};

const positions: Record<string, { x: number; y: number }> = {
  stg_customers: { x: 24, y: 38 },
  stg_orders: { x: 24, y: 170 },
  stg_products: { x: 24, y: 302 },
  int_order_items: { x: 278, y: 170 },
  fct_orders: { x: 532, y: 72 },
  dim_customers: { x: 532, y: 202 },
  mart_revenue: { x: 786, y: 126 },
  mart_retention: { x: 786, y: 286 },
};

const groupClass: Record<string, string> = {
  staging: "graph-node--staging",
  intermediate: "graph-node--intermediate",
  marts: "graph-node--marts",
  custom: "graph-node--custom",
};

type Props = {
  models: GraphModel[];
  selectedKey: string;
  onSelect: (key: string) => void;
};

export function LineageGraph({ models, selectedKey, onSelect }: Props) {
  const [zoom, setZoom] = useState(1);
  const selected = models.find((model) => model.key === selectedKey);
  const graphPositions = useMemo(() => {
    const additionalPositions = new Map(
      models
        .filter((model) => !positions[model.key])
        .map((model, index) => [model.key, { x: 786, y: 430 + index * 92 }] as const),
    );
    return new Map(models.map((model) => {
      return [model.key, positions[model.key] ?? additionalPositions.get(model.key)!] as const;
    }));
  }, [models]);
  const graphHeight = Math.max(420, ...Array.from(graphPositions.values(), (point) => point.y + 90));
  const highlighted = useMemo(() => {
    const active = new Set([selectedKey]);
    const byKey = new Map(models.map((model) => [model.key, model]));
    const collectParents = (key: string) => {
      for (const dep of byKey.get(key)?.dependsOn ?? []) {
        if (!active.has(dep)) {
          active.add(dep);
          collectParents(dep);
        }
      }
    };
    collectParents(selectedKey);
    let changed = true;
    while (changed) {
      changed = false;
      for (const model of models) {
        if (!active.has(model.key) && model.dependsOn.some((dep) => active.has(dep))) {
          active.add(model.key);
          changed = true;
        }
      }
    }
    return active;
  }, [models, selectedKey]);

  const edges = models.flatMap((model) =>
    model.dependsOn.flatMap((dependency) => {
      const from = graphPositions.get(dependency);
      const to = graphPositions.get(model.key);
      if (!from || !to) return [];
      const x1 = from.x + 180;
      const y1 = from.y + 36;
      const x2 = to.x;
      const y2 = to.y + 36;
      const middle = x1 + Math.max(32, (x2 - x1) * 0.53);
      return [{ id: `${dependency}-${model.key}`, x1, y1, x2, y2, middle, active: highlighted.has(dependency) && highlighted.has(model.key) }];
    }),
  );

  return (
    <section className="lineage-card" aria-label="Model lineage graph">
      <div className="panel-heading lineage-heading">
        <div>
          <div className="panel-kicker">Lineage</div>
          <h2>Model dependency graph</h2>
        </div>
        <div className="graph-tools">
          <span className="graph-count"><i /> {models.length} models</span>
          <button className="icon-button" aria-label="Zoom out" onClick={() => setZoom((value) => Math.max(0.65, value - 0.1))}>−</button>
          <span className="zoom-label">{Math.round(zoom * 100)}%</span>
          <button className="icon-button" aria-label="Zoom in" onClick={() => setZoom((value) => Math.min(1.35, value + 0.1))}>+</button>
          <button className="icon-button fit-button" aria-label="Reset graph zoom" onClick={() => setZoom(1)}>Fit</button>
        </div>
      </div>
      <div className="graph-canvas">
        <svg
          className="graph-svg"
          viewBox={`0 0 1000 ${graphHeight}`}
          role="img"
          aria-label="Lineage graph from staging through intermediate models to marts"
          style={{ height: graphHeight, transform: `scale(${zoom})`, transformOrigin: "top left" }}
        >
          <defs>
            <marker id="arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
              <path d="M0,0 L7,3.5 L0,7 z" fill="#a9b5b9" />
            </marker>
            <marker id="arrow-active" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
              <path d="M0,0 L7,3.5 L0,7 z" fill="#28a579" />
            </marker>
          </defs>
          <text className="graph-lane-label" x="30" y="20">STAGING</text>
          <text className="graph-lane-label" x="284" y="150">INTERMEDIATE</text>
          <text className="graph-lane-label" x="538" y="52">MARTS</text>
          {models.some((model) => model.group === "custom") && <text className="graph-lane-label" x="792" y="414">MY MODELS</text>}
          {edges.map((edge) => (
            <path
              key={edge.id}
              d={`M ${edge.x1} ${edge.y1} C ${edge.middle} ${edge.y1}, ${edge.middle} ${edge.y2}, ${edge.x2 - 9} ${edge.y2}`}
              className={edge.active ? "graph-edge graph-edge--active" : "graph-edge"}
              markerEnd={edge.active ? "url(#arrow-active)" : "url(#arrow)"}
            />
          ))}
          {models.map((model) => {
            const point = graphPositions.get(model.key)!;
            const isSelected = model.key === selectedKey;
            const isDimmed = selectedKey !== "" && !highlighted.has(model.key);
            return (
              <g
                key={model.key}
                className={`graph-node ${groupClass[model.group] ?? "graph-node--custom"}${isSelected ? " graph-node--selected" : ""}${isDimmed ? " graph-node--dimmed" : ""}`}
                transform={`translate(${point.x} ${point.y})`}
                role="button"
                tabIndex={0}
                aria-label={`Select model ${model.name}, ${model.materialization}`}
                onClick={() => onSelect(model.key)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onSelect(model.key);
                  }
                }}
              >
                <rect className="graph-node-bg" width="180" height="74" rx="8" />
                <circle className="graph-node-dot" cx="16" cy="18" r="4" />
                <text className="graph-node-name" x="28" y="22">{model.name}</text>
                <text className="graph-node-path" x="13" y="43">{model.filePath}</text>
                <text className="graph-node-type" x="13" y="61">{model.materialization.toUpperCase()}</text>
              </g>
            );
          })}
        </svg>
      </div>
      <div className="graph-footer">
        <div className="graph-legend">
          <span><i className="legend-dot legend-dot--staging" /> Staging</span>
          <span><i className="legend-dot legend-dot--intermediate" /> Intermediate</span>
          <span><i className="legend-dot legend-dot--marts" /> Marts</span>
        </div>
        <div className="graph-focus">
          <span className="focus-marker" />
          Focus: <strong>{selected?.name ?? "Select a model"}</strong>
        </div>
      </div>
    </section>
  );
}

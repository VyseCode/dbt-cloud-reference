export type ModelColumn = { name: string; dataType: string; description: string };

export type ModelRecord = {
  key: string;
  name: string;
  projectKey: string;
  resourceType: "model" | "source";
  materialization: "table" | "view" | "incremental" | "source";
  filePath: string;
  sqlText: string;
  description: string;
  columns: ModelColumn[];
  dependsOn: string[];
  group: string;
  owner: string;
};

export type ModelTestRecord = {
  key: string;
  modelKey: string;
  testType: "not_null" | "unique" | "accepted_values" | "relationships";
  columnName: string;
  config: Record<string, unknown>;
  enabled: boolean;
};

export type JobRecord = {
  key: string;
  name: string;
  description: string;
  command: "build" | "run" | "test";
  environmentKey: string;
  selectedNodes: string[];
  schedule: { enabled: boolean; cron: string; timezone: string };
  lastRunAt: string | null;
};

export type RunRecord = {
  _id: string;
  jobKey: string | null;
  command: "build" | "run" | "test";
  environmentKey: string;
  status: "queued" | "running" | "success" | "error" | "cancelled";
  selectedNodes: string[];
  nodeResults: Array<{ modelKey: string; status: string; durationMs: number }>;
  testResults: Array<{ testKey: string; modelKey: string; status: string; message: string; durationMs: number }>;
  logs: string[];
  artifacts: Array<{ name: string; path: string; format: "json" | "text"; content: string }>;
  attempt: number;
  retryOf: string | null;
  startedAt: string;
  completedAt: string | null;
  durationMs: number;
};

export type ProjectRecord = {
  key: string;
  name: string;
  description: string;
  repository: string;
  dbtVersion: string;
  environments: Array<{ key: string; name: string; type: string; target: string; isDefault: boolean }>;
};

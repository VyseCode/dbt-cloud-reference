import { Types } from "mongoose";
import { connectDb } from "@/lib/db";
import { PROJECT_KEY, modelFixtures } from "@/lib/fixtures";
import { Job } from "@/lib/models/Job";
import { ModelNode } from "@/lib/models/ModelNode";
import { ModelTest } from "@/lib/models/ModelTest";
import { Project } from "@/lib/models/Project";
import { Run } from "@/lib/models/Run";

const seededKeys = new Set(modelFixtures.map((model) => model.key));

export class ServiceError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = "ServiceError";
    this.status = status;
  }
}

export async function connect() {
  await connectDb();
}

export async function requireProject() {
  const project = await Project.findOne({ key: PROJECT_KEY }).lean();
  if (!project) throw new ServiceError("Demo project is not seeded. Run npm run seed.", 503);
  return project;
}

export async function getWorkspace() {
  await connect();
  const project = await requireProject();
  const [models, tests, jobs, runs] = await Promise.all([
    ModelNode.find({ projectKey: PROJECT_KEY }).sort({ group: 1, name: 1 }).lean(),
    ModelTest.find({ projectKey: PROJECT_KEY }).sort({ modelKey: 1, columnName: 1 }).lean(),
    Job.find({ projectKey: PROJECT_KEY }).sort({ name: 1 }).lean(),
    Run.find({ projectKey: PROJECT_KEY }).sort({ startedAt: -1 }).limit(15).lean(),
  ]);
  return { project, models, tests, jobs, runs };
}

export async function getModels() {
  await connect();
  await requireProject();
  return ModelNode.find({ projectKey: PROJECT_KEY }).sort({ group: 1, name: 1 }).lean();
}

export async function getModel(key: string) {
  await connect();
  const model = await ModelNode.findOne({ key, projectKey: PROJECT_KEY }).lean();
  if (!model) throw new ServiceError("Model not found.", 404);
  return model;
}

function makeKey(name: string) {
  return name.trim().toLowerCase().replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "");
}

async function validateDependencies(candidateKey: string, dependencies: string[]) {
  if (new Set(dependencies).size !== dependencies.length) {
    throw new ServiceError("Choose each dependency only once.");
  }
  if (dependencies.includes(candidateKey)) throw new ServiceError("A model cannot depend on itself.");
  const found = await ModelNode.find({ key: { $in: dependencies }, projectKey: PROJECT_KEY }).select("key").lean();
  if (found.length !== dependencies.length) throw new ServiceError("One or more dependencies do not exist.");

  const models = await ModelNode.find({ projectKey: PROJECT_KEY }).select("key dependsOn").lean();
  const graph = new Map<string, string[]>(models.map((model) => [model.key, model.dependsOn]));
  graph.set(candidateKey, dependencies);
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const visit = (key: string): boolean => {
    if (visiting.has(key)) return false;
    if (visited.has(key)) return true;
    visiting.add(key);
    for (const dep of graph.get(key) ?? []) if (!visit(dep)) return false;
    visiting.delete(key);
    visited.add(key);
    return true;
  };
  for (const key of graph.keys()) if (!visit(key)) throw new ServiceError("That dependency change would create a cycle.");
}

export async function createModel(input: {
  name: string;
  materialization: string;
  sqlText: string;
  description: string;
  columns: Array<{ name: string; dataType: string; description: string }>;
  dependsOn: string[];
}) {
  await connect();
  await requireProject();
  const key = makeKey(input.name);
  if (!key || await ModelNode.exists({ key, projectKey: PROJECT_KEY })) {
    throw new ServiceError("A model with that name already exists.");
  }
  await validateDependencies(key, input.dependsOn);
  const model = await ModelNode.create({
    ...input,
    key,
    name: input.name,
    projectKey: PROJECT_KEY,
    filePath: `models/${input.name}.sql`,
    group: "custom",
  });
  return model.toObject();
}

export async function updateModel(key: string, input: Record<string, unknown>) {
  await connect();
  const current = await ModelNode.findOne({ key, projectKey: PROJECT_KEY });
  if (!current) throw new ServiceError("Model not found.", 404);
  if (current.resourceType === "source") throw new ServiceError("Source definitions are read-only.");
  if (typeof input.name === "string" && input.name !== current.name) {
    const newKey = makeKey(input.name);
    const collision = await ModelNode.exists({ key: newKey, projectKey: PROJECT_KEY, _id: { $ne: current._id } });
    if (collision) throw new ServiceError("A model with that name already exists.");
    current.name = input.name;
    current.filePath = `models/${input.name}.sql`;
  }
  if (typeof input.materialization === "string") current.materialization = input.materialization;
  if (typeof input.sqlText === "string") current.sqlText = input.sqlText;
  if (typeof input.description === "string") current.description = input.description;
  if (Array.isArray(input.columns)) current.columns = input.columns as typeof current.columns;
  if (Array.isArray(input.dependsOn)) {
    await validateDependencies(key, input.dependsOn as string[]);
    current.dependsOn = input.dependsOn as string[];
  }
  await current.save();
  return current.toObject();
}

export async function getModelTests(modelKey: string) {
  await connect();
  await getModel(modelKey);
  return ModelTest.find({ projectKey: PROJECT_KEY, modelKey }).sort({ columnName: 1, testType: 1 }).lean();
}

function validateTestInput(
  testType: string,
  columnName: string,
  config: Record<string, unknown>,
  columns: Array<{ name: string }>,
) {
  if (!columns.some((column) => column.name === columnName)) {
    throw new ServiceError("Choose a column that exists on this model.");
  }
  if (testType === "accepted_values") {
    if (!Array.isArray(config.values) || config.values.length < 1 || config.values.length > 30 ||
      config.values.some((value) => typeof value !== "string" || value.length > 100)) {
      throw new ServiceError("Accepted values tests need 1–30 text values.");
    }
  }
  if (testType === "relationships") {
    const target = typeof config.to === "string" ? config.to : "";
    const [targetModel, targetColumn] = target.split(".");
    if (!targetModel || !targetColumn) throw new ServiceError("Relationships tests need a target in model.column format.");
    const targetExists = ModelNode.exists({
      key: targetModel,
      projectKey: PROJECT_KEY,
      "columns.name": targetColumn,
    });
    return targetExists;
  }
  return null;
}

export async function createModelTest(
  modelKey: string,
  input: { testType: string; columnName: string; config: Record<string, unknown>; enabled: boolean },
) {
  await connect();
  const model = await getModel(modelKey);
  const pendingTarget = validateTestInput(input.testType, input.columnName, input.config, model.columns);
  if (pendingTarget && !await pendingTarget) throw new ServiceError("Relationship target column does not exist.");
  const key = `test-${modelKey}-${input.columnName}-${input.testType}-${Date.now().toString(36)}`;
  const test = await ModelTest.create({ ...input, key, modelKey, projectKey: PROJECT_KEY });
  return test.toObject();
}

export async function updateModelTest(key: string, input: Record<string, unknown>) {
  await connect();
  const test = await ModelTest.findOne({ key, projectKey: PROJECT_KEY });
  if (!test) throw new ServiceError("Test not found.", 404);
  const model = await getModel(test.modelKey);
  const testType = typeof input.testType === "string" ? input.testType : test.testType;
  const columnName = typeof input.columnName === "string" ? input.columnName : test.columnName;
  const config = input.config && typeof input.config === "object" ? input.config as Record<string, unknown> : test.config;
  const pendingTarget = validateTestInput(testType, columnName, config, model.columns);
  if (pendingTarget && !await pendingTarget) throw new ServiceError("Relationship target column does not exist.");
  if (typeof input.testType === "string") test.testType = input.testType;
  if (typeof input.columnName === "string") test.columnName = input.columnName;
  if (input.config && typeof input.config === "object") test.config = config;
  if (typeof input.enabled === "boolean") test.enabled = input.enabled;
  await test.save();
  return test.toObject();
}

export async function deleteModelTest(key: string) {
  await connect();
  const result = await ModelTest.deleteOne({ key, projectKey: PROJECT_KEY });
  if (!result.deletedCount) throw new ServiceError("Test not found.", 404);
  return { deleted: true };
}

export async function getJobs() {
  await connect();
  await requireProject();
  return Job.find({ projectKey: PROJECT_KEY }).sort({ name: 1 }).lean();
}

async function validateJobNodes(selectedNodes: string[]) {
  if (new Set(selectedNodes).size !== selectedNodes.length) throw new ServiceError("Remove duplicate model selections.");
  if (selectedNodes.some((key) => !seededKeys.has(key))) {
    throw new ServiceError("Simulated jobs can only select the seeded demo models.");
  }
}

export async function createJob(input: {
  name: string;
  description: string;
  command: string;
  environmentKey: string;
  selectedNodes: string[];
  schedule: { enabled: boolean; cron: string; timezone: string };
}) {
  await connect();
  await requireProject();
  await validateJobNodes(input.selectedNodes);
  const key = `${makeKey(input.name)}-${Date.now().toString(36)}`;
  return (await Job.create({ ...input, key, projectKey: PROJECT_KEY })).toObject();
}

export async function updateJob(key: string, input: Record<string, unknown>) {
  await connect();
  const job = await Job.findOne({ key, projectKey: PROJECT_KEY });
  if (!job) throw new ServiceError("Job not found.", 404);
  if (Array.isArray(input.selectedNodes)) await validateJobNodes(input.selectedNodes as string[]);
  if (typeof input.name === "string") job.name = input.name;
  if (typeof input.description === "string") job.description = input.description;
  if (typeof input.command === "string") job.command = input.command;
  if (typeof input.environmentKey === "string") job.environmentKey = input.environmentKey;
  if (Array.isArray(input.selectedNodes)) job.selectedNodes = input.selectedNodes as string[];
  if (input.schedule && typeof input.schedule === "object") {
    job.schedule = input.schedule as typeof job.schedule;
  }
  await job.save();
  return job.toObject();
}

function getDependencyOrder(models: Array<{ key: string; dependsOn: string[] }>, selected: string[]) {
  const byKey = new Map(models.map((model) => [model.key, model]));
  const order: string[] = [];
  const visited = new Set<string>();
  const visit = (key: string) => {
    if (visited.has(key)) return;
    const model = byKey.get(key);
    if (!model) throw new ServiceError(`Unknown model selection: ${key}`);
    for (const dependency of model.dependsOn) if (byKey.has(dependency)) visit(dependency);
    visited.add(key);
    order.push(key);
  };
  for (const key of selected) visit(key);
  return order;
}

async function completeRun(runId: Types.ObjectId, selectedKeys: string[], command: string, attempt: number) {
  try {
    await connect();
    const models = await ModelNode.find({ projectKey: PROJECT_KEY, key: { $in: selectedKeys } }).lean();
    const tests = await ModelTest.find({
      projectKey: PROJECT_KEY,
      modelKey: { $in: selectedKeys },
      enabled: true,
    }).sort({ modelKey: 1, columnName: 1 }).lean();
    const started = Date.now();
    const nodeResults = command === "test" ? [] : selectedKeys.map((modelKey, index) => ({
      modelKey,
      status: "success",
      durationMs: 180 + ((modelKey.length * 31 + index * 47 + attempt * 19) % 540),
    }));
    const testResults = command === "run" ? [] : tests.map((test, index) => ({
      testKey: test.key,
      modelKey: test.modelKey,
      status: "pass",
      message: `PASS ${test.testType}(${test.columnName}) — simulated`,
      durationMs: 12 + ((test.key.length * 7 + index * 11) % 46),
    }));
    const logs = [
      `09:42:11  Running with dbt=1.9.4 (simulation only)`,
      `09:42:11  Found ${models.length} allow-listed model${models.length === 1 ? "" : "s"}`,
      ...(nodeResults.map((result) => `09:42:12  ${result.status.toUpperCase()} ${result.modelKey} (${result.durationMs}ms)`)),
      ...(testResults.map((result) => `09:42:13  ${result.message}`)),
      `09:42:14  Completed ${command} with ${nodeResults.length} model(s) and ${testResults.length} test(s)`,
      `09:42:14  This run is simulated. No SQL was executed and no warehouse was contacted.`,
    ];
    const completedAt = new Date();
    const durationMs = Math.max(1000, Date.now() - started + 700);
    const manifest = {
      metadata: { generated_at: completedAt.toISOString(), simulation: true, dbt_version: "1.9.4" },
      nodes: models.map((model) => ({
        unique_id: `model.northstar_analytics.${model.key}`,
        name: model.name,
        resource_type: model.resourceType,
        depends_on: model.dependsOn.map((key: string) => `model.northstar_analytics.${key}`),
      })),
    };
    const runResults = { status: "success", command, selected: selectedKeys, nodeResults, testResults };
    await Run.updateOne(
      { _id: runId, status: "running" },
      {
        $set: {
          status: "success",
          nodeResults,
          testResults,
          logs,
          artifacts: [
            { name: "manifest.json", path: "target/manifest.json", format: "json", content: JSON.stringify(manifest, null, 2) },
            { name: "run_results.json", path: "target/run_results.json", format: "json", content: JSON.stringify(runResults, null, 2) },
            { name: "logs.txt", path: "logs/dbt.log", format: "text", content: logs.join("\n") },
          ],
          completedAt,
          durationMs,
        },
      },
    );
    if (models.length !== selectedKeys.length) throw new Error("A model disappeared during simulation.");
  } catch (error) {
    await Run.updateOne(
      { _id: runId, status: "running" },
      {
        $set: {
          status: "error",
          completedAt: new Date(),
          logs: ["Simulation stopped before completion.", error instanceof Error ? error.message : "Unknown service error."],
        },
      },
    );
  }
}

export async function createRun(input: {
  command: string;
  environmentKey: string;
  selectedNodes?: string[];
  jobKey?: string;
  retryOf?: Types.ObjectId;
  attempt?: number;
}) {
  await connect();
  await requireProject();
  let command = input.command;
  let environmentKey = input.environmentKey;
  const jobKey = input.jobKey ?? null;
  let requested = input.selectedNodes;
  if (jobKey) {
    const job = await Job.findOne({ key: jobKey, projectKey: PROJECT_KEY }).lean();
    if (!job) throw new ServiceError("Job not found.", 404);
    command = job.command;
    environmentKey = job.environmentKey;
    requested = job.selectedNodes;
    await Job.updateOne({ _id: job._id }, { $set: { lastRunAt: new Date() } });
  }
  const defaultSelection = modelFixtures.filter((model) => model.resourceType === "model").map((model) => model.key);
  const requestedKeys = requested?.length ? requested : defaultSelection;
  if (requestedKeys.some((key) => !seededKeys.has(key))) {
    throw new ServiceError("Simulated runs are limited to allow-listed seeded models.");
  }
  await validateJobNodes(requestedKeys);
  const allModels = await ModelNode.find({ projectKey: PROJECT_KEY }).select("key dependsOn").lean();
  const selectedKeys = command === "test"
    ? [...new Set(requestedKeys)]
    : getDependencyOrder(allModels, requestedKeys);

  const run = await Run.create({
    projectKey: PROJECT_KEY,
    jobKey,
    command,
    environmentKey,
    selectedNodes: selectedKeys,
    status: "running",
    attempt: input.attempt ?? 1,
    retryOf: input.retryOf ?? null,
    startedAt: new Date(),
    logs: ["09:42:10  Starting local simulation…", "09:42:11  Resolving allow-listed model selection"],
  });
  const runId = run._id as Types.ObjectId;
  setTimeout(() => void completeRun(runId, selectedKeys, command, input.attempt ?? 1), 1400);
  return run.toObject();
}

export async function getRuns(limit = 30) {
  await connect();
  await requireProject();
  return Run.find({ projectKey: PROJECT_KEY }).sort({ startedAt: -1 }).limit(limit).lean();
}

export async function getRun(id: string) {
  await connect();
  if (!Types.ObjectId.isValid(id)) throw new ServiceError("Run id is invalid.", 400);
  const run = await Run.findOne({ _id: id, projectKey: PROJECT_KEY }).lean();
  if (!run) throw new ServiceError("Run not found.", 404);
  return run;
}

export async function cancelRun(id: string) {
  await connect();
  if (!Types.ObjectId.isValid(id)) throw new ServiceError("Run id is invalid.", 400);
  const result = await Run.findOneAndUpdate(
    { _id: id, projectKey: PROJECT_KEY, status: { $in: ["queued", "running"] } },
    { $set: { status: "cancelled", completedAt: new Date(), logs: ["Run cancelled by user.", "No SQL was executed."] } },
    { new: true },
  ).lean();
  if (!result) throw new ServiceError("Only queued or running simulations can be cancelled.", 409);
  return result;
}

export async function retryRun(id: string) {
  const previous = await getRun(id);
  if (previous.status === "running" || previous.status === "queued") {
    throw new ServiceError("Wait for this run to finish before retrying.", 409);
  }
  return createRun({
    command: previous.command,
    environmentKey: previous.environmentKey,
    selectedNodes: previous.selectedNodes,
    jobKey: previous.jobKey ?? undefined,
    retryOf: previous._id as Types.ObjectId,
    attempt: previous.attempt + 1,
  });
}

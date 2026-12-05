import mongoose, { Schema } from "mongoose";

const TestResultSchema = new Schema(
  {
    testKey: { type: String, required: true },
    modelKey: { type: String, required: true },
    status: { type: String, enum: ["pass", "fail", "skip"], required: true },
    message: { type: String, required: true },
    durationMs: { type: Number, default: 0 },
  },
  { _id: false },
);

const ArtifactSchema = new Schema(
  {
    name: { type: String, required: true },
    path: { type: String, required: true },
    format: { type: String, enum: ["json", "text"], default: "json" },
    content: { type: String, required: true },
  },
  { _id: false },
);

const RunSchema = new Schema(
  {
    projectKey: { type: String, required: true, index: true },
    jobKey: { type: String, default: null },
    command: { type: String, enum: ["build", "run", "test"], required: true },
    environmentKey: { type: String, default: "dev" },
    status: {
      type: String,
      enum: ["queued", "running", "success", "error", "cancelled"],
      default: "queued",
      index: true,
    },
    selectedNodes: { type: [String], default: [] },
    nodeResults: {
      type: [
        new Schema(
          {
            modelKey: { type: String, required: true },
            status: { type: String, enum: ["success", "error", "skipped"], required: true },
            durationMs: { type: Number, default: 0 },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
    testResults: { type: [TestResultSchema], default: [] },
    logs: { type: [String], default: [] },
    artifacts: { type: [ArtifactSchema], default: [] },
    attempt: { type: Number, default: 1 },
    retryOf: { type: Schema.Types.ObjectId, default: null },
    startedAt: { type: Date, default: Date.now },
    completedAt: { type: Date, default: null },
    durationMs: { type: Number, default: 0 },
  },
  { timestamps: true, versionKey: false },
);

export const Run = mongoose.models.Run ?? mongoose.model("Run", RunSchema);

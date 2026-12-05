import mongoose, { Schema } from "mongoose";

const JobSchema = new Schema(
  {
    key: { type: String, required: true, unique: true },
    projectKey: { type: String, required: true, index: true },
    name: { type: String, required: true },
    description: { type: String, default: "" },
    command: { type: String, enum: ["build", "run", "test"], default: "build" },
    environmentKey: { type: String, default: "dev" },
    selectedNodes: { type: [String], default: [] },
    schedule: {
      enabled: { type: Boolean, default: false },
      cron: { type: String, default: "0 6 * * 1-5" },
      timezone: { type: String, default: "UTC" },
    },
    lastRunAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false },
);

export const Job = mongoose.models.Job ?? mongoose.model("Job", JobSchema);

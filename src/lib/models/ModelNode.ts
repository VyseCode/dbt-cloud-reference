import mongoose, { Schema } from "mongoose";

const ColumnSchema = new Schema(
  {
    name: { type: String, required: true },
    dataType: { type: String, required: true },
    description: { type: String, default: "" },
  },
  { _id: false },
);

const ModelNodeSchema = new Schema(
  {
    key: { type: String, required: true, unique: true },
    projectKey: { type: String, required: true, index: true },
    name: { type: String, required: true },
    resourceType: { type: String, enum: ["model", "source"], default: "model" },
    materialization: { type: String, enum: ["table", "view", "incremental", "source"], default: "view" },
    filePath: { type: String, required: true },
    sqlText: { type: String, default: "" },
    description: { type: String, default: "" },
    columns: { type: [ColumnSchema], default: [] },
    dependsOn: { type: [String], default: [] },
    group: { type: String, default: "models" },
    owner: { type: String, default: "Analytics engineering" },
  },
  { timestamps: true, versionKey: false },
);

export const ModelNode =
  mongoose.models.ModelNode ?? mongoose.model("ModelNode", ModelNodeSchema);

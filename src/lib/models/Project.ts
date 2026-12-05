import mongoose, { Schema } from "mongoose";

const EnvironmentSchema = new Schema(
  {
    key: { type: String, required: true },
    name: { type: String, required: true },
    type: { type: String, enum: ["development", "deployment"], default: "development" },
    target: { type: String, required: true },
    isDefault: { type: Boolean, default: false },
  },
  { _id: false },
);

const ProjectSchema = new Schema(
  {
    key: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    description: { type: String, default: "" },
    repository: { type: String, required: true },
    dbtVersion: { type: String, default: "1.9" },
    environments: { type: [EnvironmentSchema], default: [] },
    updatedAt: { type: Date, default: Date.now },
  },
  { timestamps: true, versionKey: false },
);

export const Project =
  (mongoose.models.Project as mongoose.Model<mongoose.InferSchemaType<typeof ProjectSchema>>) ??
  mongoose.model("Project", ProjectSchema);

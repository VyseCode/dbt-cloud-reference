import mongoose, { Schema } from "mongoose";

const ModelTestSchema = new Schema(
  {
    key: { type: String, required: true, unique: true },
    projectKey: { type: String, required: true, index: true },
    modelKey: { type: String, required: true, index: true },
    testType: {
      type: String,
      enum: ["not_null", "unique", "accepted_values", "relationships"],
      required: true,
    },
    columnName: { type: String, required: true },
    config: { type: Schema.Types.Mixed, default: {} },
    enabled: { type: Boolean, default: true },
  },
  { timestamps: true, versionKey: false },
);

ModelTestSchema.index({ modelKey: 1, columnName: 1, testType: 1 });

export const ModelTest =
  mongoose.models.ModelTest ?? mongoose.model("ModelTest", ModelTestSchema);

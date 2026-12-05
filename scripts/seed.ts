import mongoose from "mongoose";
import { connectDb } from "../src/lib/db";
import {
  PROJECT_KEY,
  jobFixtures,
  modelFixtures,
  projectFixture,
  testFixtures,
} from "../src/lib/fixtures";
import { Job } from "../src/lib/models/Job";
import { ModelNode } from "../src/lib/models/ModelNode";
import { ModelTest } from "../src/lib/models/ModelTest";
import { Project } from "../src/lib/models/Project";

async function seed() {
  await connectDb();

  await Project.updateOne({ key: PROJECT_KEY }, { $setOnInsert: projectFixture }, { upsert: true });

  for (const model of modelFixtures) {
    await ModelNode.updateOne(
      { key: model.key },
      { $setOnInsert: { ...model, projectKey: PROJECT_KEY } },
      { upsert: true },
    );
  }
  for (const test of testFixtures) {
    await ModelTest.updateOne(
      { key: test.key },
      { $setOnInsert: { ...test, projectKey: PROJECT_KEY } },
      { upsert: true },
    );
  }
  for (const job of jobFixtures) {
    await Job.updateOne(
      { key: job.key },
      { $setOnInsert: { ...job, projectKey: PROJECT_KEY } },
      { upsert: true },
    );
  }

  const [projects, models, tests, jobs] = await Promise.all([
    Project.countDocuments({ key: PROJECT_KEY }),
    ModelNode.countDocuments({ projectKey: PROJECT_KEY }),
    ModelTest.countDocuments({ projectKey: PROJECT_KEY }),
    Job.countDocuments({ projectKey: PROJECT_KEY }),
  ]);
  console.log(`Seed complete: ${projects} project, ${models} models, ${tests} tests, ${jobs} jobs.`);
}

seed()
  .catch((error: unknown) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });

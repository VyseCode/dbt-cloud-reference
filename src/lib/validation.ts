import { z } from "zod";

const columnSchema = z.object({
  name: z.string().trim().min(1).max(64).regex(/^[a-zA-Z_][a-zA-Z0-9_]*$/),
  dataType: z.string().trim().min(1).max(40),
  description: z.string().trim().max(500).default(""),
});

export const modelCreateSchema = z.object({
  name: z.string().trim().min(2).max(64).regex(/^[a-zA-Z_][a-zA-Z0-9_]*$/),
  materialization: z.enum(["table", "view", "incremental"]).default("view"),
  sqlText: z.string().max(20000).default("select 1 as example"),
  description: z.string().trim().max(1000).default(""),
  columns: z.array(columnSchema).max(40).default([]),
  dependsOn: z.array(z.string().min(1).max(80)).max(20).default([]),
});

export const modelUpdateSchema = z.object({
  name: z.string().trim().min(2).max(64).regex(/^[a-zA-Z_][a-zA-Z0-9_]*$/).optional(),
  materialization: z.enum(["table", "view", "incremental"]).optional(),
  sqlText: z.string().max(20000).optional(),
  description: z.string().trim().max(1000).optional(),
  columns: z.array(columnSchema).max(40).optional(),
  dependsOn: z.array(z.string().min(1).max(80)).max(20).optional(),
});

export const testCreateSchema = z.object({
  testType: z.enum(["not_null", "unique", "accepted_values", "relationships"]),
  columnName: z.string().trim().min(1).max(64).regex(/^[a-zA-Z_][a-zA-Z0-9_]*$/),
  config: z.record(z.string(), z.unknown()).default({}),
  enabled: z.boolean().default(true),
});

export const testUpdateSchema = z.object({
  testType: z.enum(["not_null", "unique", "accepted_values", "relationships"]).optional(),
  columnName: z.string().trim().min(1).max(64).regex(/^[a-zA-Z_][a-zA-Z0-9_]*$/).optional(),
  config: z.record(z.string(), z.unknown()).optional(),
  enabled: z.boolean().optional(),
});

const jobFields = {
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(500).default(""),
  command: z.enum(["build", "run", "test"]).default("build"),
  environmentKey: z.enum(["dev", "ci", "prod"]).default("dev"),
  selectedNodes: z.array(z.string().min(1).max(80)).min(1).max(30),
  schedule: z.object({
    enabled: z.boolean().default(false),
    cron: z.string().trim().min(5).max(80).default("0 6 * * 1-5"),
    timezone: z.enum(["UTC", "America/Los_Angeles", "America/New_York", "Europe/London"]).default("UTC"),
  }).default({ enabled: false, cron: "0 6 * * 1-5", timezone: "UTC" }),
};

export const jobCreateSchema = z.object(jobFields);
export const jobUpdateSchema = z.object({
  name: jobFields.name.optional(),
  description: jobFields.description.optional(),
  command: jobFields.command.optional(),
  environmentKey: jobFields.environmentKey.optional(),
  selectedNodes: z.array(z.string().min(1).max(80)).min(1).max(30).optional(),
  schedule: jobFields.schedule.optional(),
});

export const runCreateSchema = z.object({
  command: z.enum(["build", "run", "test"]).default("build"),
  environmentKey: z.enum(["dev", "ci", "prod"]).default("dev"),
  selectedNodes: z.array(z.string().min(1).max(80)).max(30).optional(),
  jobKey: z.string().min(1).max(80).optional(),
});


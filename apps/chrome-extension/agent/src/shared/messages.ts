import { z } from "zod";
import { baseFor, remote } from "../providers/registry";
import { languages } from "./types";
const config = z
  .strictObject({
    provider: z.string().max(40),
    language: z.enum(languages).default("English"),
    base: z.string().max(2048),
    model: z.string().trim().min(1).max(250),
    fallback: z.string().max(250),
    effort: z.number().int().min(0).max(3).default(2),
    tools: z.boolean(),
    vision: z.boolean(),
    trusted: z.boolean(),
    history: z.boolean(),
    free: z.boolean(),
    context: z.number().int().min(4096).max(1000000),
    steps: z.number().int().min(1).max(100),
    inputRate: z.number().nonnegative(),
    outputRate: z.number().nonnegative(),
    limit: z.number().nonnegative(),
    speed: z.enum(["Fast", "Normal", "Slow"]),
    theme: z.enum(["System", "Light", "Dark"]),
    allow: z.string().max(4096),
    block: z.string().max(4096),
  })
  .refine((c) => {
    try {
      baseFor(c);
      return !remote(c) || c.free || c.inputRate + c.outputRate > 0;
    } catch {
      return false;
    }
  });
const id = z.uuid();
export const message = z.union([
  z.strictObject({
    type: z.literal("chat"),
    parentId: id.optional(),
    id: id.optional(),
    prompt: z.string().trim().min(1).max(10000),
    config,
    attachment: z
      .strictObject({ name: z.string().max(255), text: z.string().max(24000) })
      .optional(),
  }),
  z.strictObject({
    type: z.literal("start"),
    parentId: id.optional(),
    automatic: z.boolean().optional(),
    tab: z.number().int().positive(),
    url: z.string().url(),
    prompt: z.string().trim().min(1).max(3000),
    config,
    demo: z.boolean(),
    attachment: z
      .strictObject({ name: z.string().max(255), text: z.string().max(24000) })
      .optional(),
  }),
  z.strictObject({ type: z.enum(["pause", "resume", "stop", "cleanup"]), id }),
  z.strictObject({
    type: z.literal("approve"),
    id,
    approval: z.uuid(),
    reviewedText: z.string().trim().min(1).max(12000).optional(),
    fills: z
      .array(
        z.strictObject({
          id: z.number().int().positive(),
          value: z.string().max(5000),
        }),
      )
      .max(200)
      .optional(),
    upload: z
      .strictObject({
        name: z.string().max(255),
        type: z.string().max(180),
        data: z.string().max(7000000),
      })
      .optional(),
  }),
]);

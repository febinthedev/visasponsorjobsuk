import type Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";
import { anthropicBatches, type BatchRequest } from "./ai-client";

// Stands in for the SDK's client.messages.batches, recording what it was asked.
function fakeSdk(status: string) {
  const calls: { method: string; args: unknown[] }[] = [];
  const record = (method: string, result: unknown) => async (...args: unknown[]) => {
    calls.push({ method, args });
    return result;
  };
  const results = [{ custom_id: "check-1", result: { type: "expired" } }];
  const batches = {
    create: record("create", { id: "msgbatch_1" }),
    retrieve: record("retrieve", { id: "msgbatch_1", processing_status: status }),
    results: record("results", (async function* () { yield* results; })()),
    cancel: record("cancel", { id: "msgbatch_1" }),
  };
  return { sdk: { messages: { batches } } as unknown as Anthropic, calls };
}

describe("anthropicBatches", () => {
  it("creates a batch from the requests and returns its ID", async () => {
    const { sdk, calls } = fakeSdk("in_progress");
    const requests = [{ custom_id: "check-1", params: { model: "claude-haiku-5-5" } }] as unknown as BatchRequest[];
    expect(await anthropicBatches(sdk).create(requests)).toBe("msgbatch_1");
    expect(calls).toEqual([{ method: "create", args: [{ requests }] }]);
  });

  it("says a batch has ended only when its processing has ended", async () => {
    expect(await anthropicBatches(fakeSdk("in_progress").sdk).ended("msgbatch_1")).toBe(false);
    expect(await anthropicBatches(fakeSdk("canceling").sdk).ended("msgbatch_1")).toBe(false);
    expect(await anthropicBatches(fakeSdk("ended").sdk).ended("msgbatch_1")).toBe(true);
  });

  it("yields each result with its request's ID", async () => {
    const out = [];
    for await (const r of anthropicBatches(fakeSdk("ended").sdk).results("msgbatch_1")) out.push(r);
    expect(out).toEqual([{ custom_id: "check-1", result: { type: "expired" } }]);
  });

  it("cancels a batch", async () => {
    const { sdk, calls } = fakeSdk("in_progress");
    await anthropicBatches(sdk).cancel("msgbatch_1");
    expect(calls).toEqual([{ method: "cancel", args: ["msgbatch_1"] }]);
  });
});

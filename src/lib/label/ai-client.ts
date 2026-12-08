// The Message Batches API as the AI sponsorship check uses it (design 2026-12-08: batches from day
// one, half price). A thin layer over @anthropic-ai/sdk, so tests can use a fake client instead.
import Anthropic from "@anthropic-ai/sdk";
import type { BatchResult } from "./ai-check";

export type BatchRequest = { custom_id: string; params: Anthropic.Messages.MessageCreateParamsNonStreaming };
export type BatchClient = {
  create(requests: BatchRequest[]): Promise<string>; // the batch's ID
  ended(batchId: string): Promise<boolean>;
  results(batchId: string): AsyncIterable<{ custom_id: string; result: BatchResult }>;
  cancel(batchId: string): Promise<void>;
};

// The SDK reads ANTHROPIC_API_KEY from the environment; it is never logged.
export function anthropicBatches(client: Anthropic = new Anthropic()): BatchClient {
  const batches = client.messages.batches;
  return {
    create: async (requests) => (await batches.create({ requests })).id,
    ended: async (id) => (await batches.retrieve(id)).processing_status === "ended",
    async *results(id) {
      for await (const r of await batches.results(id)) yield { custom_id: r.custom_id, result: r.result };
    },
    cancel: async (id) => {
      await batches.cancel(id);
    },
  };
}

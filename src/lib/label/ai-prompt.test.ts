import { describe, expect, it } from "vitest";
import { INSTRUCTIONS, requestFor, SCHEMA } from "./ai-prompt";

describe("requestFor", () => {
  it("asks for the agreed answer shape, with the instructions cached for an hour", () => {
    const p = requestFor("haiku", "Job title: X\n\nWe do sponsor visas!");
    expect(p.model).toBe("claude-haiku-5-5");
    expect(p.max_tokens).toBe(4000);
    expect(p.system).toEqual([{ type: "text", text: INSTRUCTIONS, cache_control: { type: "ephemeral", ttl: "1h" } }]);
    expect(p.messages).toEqual([{ role: "user", content: "<ad>\nJob title: X\n\nWe do sponsor visas!\n</ad>" }]);
    expect(p.output_config).toEqual({ effort: "medium", format: { type: "json_schema", schema: SCHEMA } });
    expect(requestFor("sonnet", "x").model).toBe("claude-sonnet-5-5");
  });

  it("carries all 20 examples, including the founder's Apolitical and Niantic rulings", () => {
    expect(INSTRUCTIONS.match(/^- ".*" -> /gm)).toHaveLength(20);
    expect(INSTRUCTIONS).toContain('- "Visa sponsorship: UK national or visa holder preferred, but not a dealbreaker" -> not_offered (a preference, not a promise to sponsor)');
    expect(INSTRUCTIONS).toContain('- "We welcome applications from candidates who require visa sponsorship." -> offered (invites people who need sponsorship)');
  });
});

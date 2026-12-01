import { describe, expect, it, vi } from "vitest";
import { sendTelegram } from "./send";

describe("sendTelegram", () => {
  it("sends an HTML message to the chat, without link previews", async () => {
    const fetchFn = vi.fn(async () => new Response(JSON.stringify({ ok: true, result: { message_id: 7 } }))) as unknown as typeof fetch;
    await sendTelegram({ token: "T0K", chatId: "@channel", html: "<b>Hi</b>" }, fetchFn);

    const [url, init] = (fetchFn as unknown as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toBe("https://api.telegram.org/botT0K/sendMessage");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ chat_id: "@channel", text: "<b>Hi</b>", parse_mode: "HTML", link_preview_options: { is_disabled: true } });
  });

  // Kept with the job so a wrong or closed job's post can be deleted later (founder 2026-12-01).
  it("returns the ID Telegram gave the message", async () => {
    const fetchFn = (async () => new Response(JSON.stringify({ ok: true, result: { message_id: 412 } }))) as unknown as typeof fetch;
    expect(await sendTelegram({ token: "T0K", chatId: "@channel", html: "x" }, fetchFn)).toBe(412);
  });

  it("fails with Telegram's reason, without the token in the message", async () => {
    const fetchFn = (async () => new Response(JSON.stringify({ ok: false, description: "Bad Request: chat not found" }), { status: 400 })) as unknown as typeof fetch;
    await expect(sendTelegram({ token: "T0K", chatId: "1", html: "x" }, fetchFn)).rejects.toThrow(/^Telegram: Bad Request: chat not found$/);
  });
});

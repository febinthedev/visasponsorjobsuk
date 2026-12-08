import { describe, expect, it, vi } from "vitest";
import { deleteTelegram, editTelegram, sendTelegram } from "./send";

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

// Used to withdraw posts of jobs that lost Sponsorship offered (design 2026-12-08 §8).
describe("deleteTelegram", () => {
  it("deletes the message from the chat", async () => {
    const fetchFn = vi.fn(async () => new Response(JSON.stringify({ ok: true, result: true }))) as unknown as typeof fetch;
    await deleteTelegram({ token: "T0K", chatId: "@channel", messageId: 412 }, fetchFn);

    const [url, init] = (fetchFn as unknown as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toBe("https://api.telegram.org/botT0K/deleteMessage");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ chat_id: "@channel", message_id: 412 });
  });

  it("fails with Telegram's reason, without the token in the message", async () => {
    const fetchFn = (async () => new Response(JSON.stringify({ ok: false, description: "Bad Request: message can't be deleted" }), { status: 400 })) as unknown as typeof fetch;
    await expect(deleteTelegram({ token: "T0K", chatId: "1", messageId: 1 }, fetchFn)).rejects.toThrow(/^Telegram: Bad Request: message can't be deleted$/);
  });
});

describe("editTelegram", () => {
  it("replaces the message's text with HTML, without link previews", async () => {
    const fetchFn = vi.fn(async () => new Response(JSON.stringify({ ok: true, result: { message_id: 412 } }))) as unknown as typeof fetch;
    await editTelegram({ token: "T0K", chatId: "@channel", messageId: 412, html: "<b>Gone</b>" }, fetchFn);

    const [url, init] = (fetchFn as unknown as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toBe("https://api.telegram.org/botT0K/editMessageText");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ chat_id: "@channel", message_id: 412, text: "<b>Gone</b>", parse_mode: "HTML", link_preview_options: { is_disabled: true } });
  });

  it("fails with Telegram's reason, without the token in the message", async () => {
    const fetchFn = (async () => new Response("not json", { status: 502 })) as unknown as typeof fetch;
    await expect(editTelegram({ token: "T0K", chatId: "1", messageId: 1, html: "x" }, fetchFn)).rejects.toThrow(/^Telegram: HTTP 502$/);
  });
});

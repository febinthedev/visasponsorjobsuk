// Sends one message through the Telegram Bot API (https://core.telegram.org/bots/api#sendmessage).
// Used for the job channel and for run reports to the founder. Errors carry Telegram's reason but
// never the bot token, which is part of the URL. Returns the message's ID in the chat.
export type TelegramMessage = { token: string; chatId: string; html: string };

export async function sendTelegram({ token, chatId, html }: TelegramMessage, fetchFn: typeof fetch = fetch): Promise<number> {
  const res = await fetchFn(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text: html, parse_mode: "HTML", link_preview_options: { is_disabled: true } }),
    signal: AbortSignal.timeout(30_000),
  });
  const body = (await res.json().catch(() => ({}))) as { ok?: boolean; description?: string; result?: { message_id: number } };
  if (!res.ok || !body.ok || !body.result) throw new Error(`Telegram: ${body.description ?? `HTTP ${res.status}`}`);
  return body.result.message_id;
}

// Text from employers or runs goes inside HTML messages: &, < and > must be escaped.
export const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

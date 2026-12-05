// Posts every job waiting for the Telegram channel now, instead of waiting for the next collection run.
// Used to fill the channel with the jobs already live (founder 2026-11-30: new visitors should have
// something to see). Safe to run again: posted jobs are recorded and never posted twice.
//
//   npm run channel:post                 post everything waiting (one post every 3.5 s)
//   npm run channel:post -- --limit=10   post at most 10
import { db } from "@/db";
import { postNewJobs } from "@/lib/telegram/channel";
import { sendTelegram } from "@/lib/telegram/send";

const limitArg = process.argv.find((a) => a.startsWith("--limit="))?.split("=")[1];
const limit = limitArg === undefined ? undefined : Number(limitArg);

async function main(): Promise<number> {
  const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_CHANNEL_ID: channel } = process.env;
  if (!token || !channel) {
    console.error("TELEGRAM_BOT_TOKEN and TELEGRAM_CHANNEL_ID must be set.");
    return 1;
  }
  console.log(`Posting ${limit === undefined ? "every waiting job" : `up to ${limit} jobs`} to the channel, one every 3.5 s…`);
  const r = await postNewJobs(db, (html) => sendTelegram({ token, chatId: channel, html }), new Date(), { limit });
  console.log(`Posted ${r.posted}; still waiting: ${r.waiting}.${r.error ? ` Stopped: ${r.error} (run again to continue).` : ""}`);
  return r.error ? 1 : 0;
}

main()
  .then((code) => (process.exitCode = code))
  .finally(() => db.$client.end({ timeout: 10 }));

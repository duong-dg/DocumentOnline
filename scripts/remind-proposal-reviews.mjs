import { setTimeout } from "node:timers/promises";
import { database } from "../lib/db.mjs";
import { remindOverdueProposals } from "../lib/proposal-reminders.mjs";
import { moduleEnabled } from "../lib/modules.mjs";

const watch = process.argv.includes("--watch");
const enabled = moduleEnabled("proposals");
const stop = new AbortController();
process.once("SIGTERM",()=>stop.abort());
process.once("SIGINT",()=>stop.abort());

try {
  do {
    try {
      const count = await remindOverdueProposals();
      if (count || !watch) console.log(`Đã gửi ${count} thông báo quá hạn.`);
    } catch (error) {
      if (!watch) throw error;
      console.error("Không thể chạy nhắc quá hạn",error.code || error.name);
    }
    if (watch && !stop.signal.aborted) {
      await setTimeout(5 * 60 * 1000,undefined,{signal:stop.signal}).catch(error=>{
        if (error.name !== "AbortError") throw error;
      });
    }
  } while (watch && !stop.signal.aborted);
} finally {
  if (enabled) await database().end();
}

import { app } from "./app.js";
import { env } from "./config/env.js";
import { migrate } from "./db/migrate.js";
import { lockPool, pool } from "./db/client.js";

await migrate();
const server = app.listen(env.PORT, "127.0.0.1", () => {
  console.log("AI Helpdesk API listening at http://127.0.0.1:" + env.PORT);
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    server.close(() => {
      void Promise.all([pool.end(), lockPool.end()]).finally(() => process.exit(0));
    });
  });
}

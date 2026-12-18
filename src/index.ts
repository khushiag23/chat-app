import express from "express";
import { env } from "./config/env.js";
import { errorHandler } from "./middleware/error-handler.js";
import { prisma } from "./lib/prisma.js";
import { chatRouter } from "./routes/chat-routes.js";
import { userRouter } from "./routes/user-routes.js";

const app = express();

app.use(express.json({ limit: "16kb" }));
app.get("/health", (_request, response) => response.json({ status: "ok" }));
app.use("/chat", chatRouter);
app.use("/user", userRouter);
app.use(errorHandler);

const server = app.listen(env.PORT, () => {
  console.log(`Chat API listening on port ${env.PORT}`);
});

function shutdown() {
  server.close((error) => {
    if (error) {
      console.error("Failed to close the HTTP server", error);
      process.exitCode = 1;
      return;
    }
    void prisma
      .$disconnect()
      .then(() => {
        process.exitCode = 0;
      })
      .catch((disconnectError: unknown) => {
        console.error("Failed to disconnect Prisma", disconnectError);
        process.exitCode = 1;
      });
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

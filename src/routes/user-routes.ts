import { Router } from "express";
import { z } from "zod";
import { listUserChats } from "../services/chat-service.js";

export const userRouter = Router();

userRouter.get("/:userId/chats", async (request, response, next) => {
  try {
    const userId = z.string().uuid().parse(request.params.userId);
    response.json({ chats: await listUserChats(userId) });
  } catch (error) {
    next(error);
  }
});

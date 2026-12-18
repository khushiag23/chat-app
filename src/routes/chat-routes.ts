import { Router } from "express";
import { z } from "zod";
import {
  createOrGetChat,
  getMessages,
  markMessageRead,
  sendMessage,
  updateLastSeen,
} from "../services/chat-service.js";

export const chatRouter = Router();

const idSchema = z.string().uuid().transform((id) => id.toLowerCase());
const messageIdSchema = z.string().min(1).refine((id) => !id.includes("/"), {
  message: "Message ID must not contain a slash",
});
const createChatSchema = z.object({
  userAId: idSchema,
  userBId: idSchema,
}).refine((input) => input.userAId !== input.userBId, {
  message: "A chat requires two distinct users",
});

chatRouter.post("/create", async (request, response, next) => {
  try {
    const input = createChatSchema.parse(request.body);
    response.status(201).json(await createOrGetChat(input.userAId, input.userBId));
  } catch (error) {
    next(error);
  }
});

chatRouter.post("/:chatId/message/send", async (request, response, next) => {
  try {
    const chatId = idSchema.parse(request.params.chatId);
    const input = z.object({ senderId: idSchema, text: z.string().trim().min(1).max(4000) }).parse(
      request.body,
    );
    response.status(201).json(await sendMessage(chatId, input.senderId, input.text));
  } catch (error) {
    next(error);
  }
});

chatRouter.get("/:chatId/messages", async (request, response, next) => {
  try {
    const chatId = idSchema.parse(request.params.chatId);
    const limitInput = request.query.limit ?? "50";
    const limit = z.coerce.number().int().min(1).max(100).parse(limitInput);
    response.json({ messages: await getMessages(chatId, limit) });
  } catch (error) {
    next(error);
  }
});

chatRouter.post("/:chatId/message/:messageId/read", async (request, response, next) => {
  try {
    const chatId = idSchema.parse(request.params.chatId);
    const messageId = messageIdSchema.parse(request.params.messageId);
    const input = z.object({ userId: idSchema }).parse(request.body);
    response.json(await markMessageRead(chatId, messageId, input.userId));
  } catch (error) {
    next(error);
  }
});

chatRouter.post("/:chatId/lastseen", async (request, response, next) => {
  try {
    const chatId = idSchema.parse(request.params.chatId);
    const input = z.object({ userId: idSchema, messageId: messageIdSchema }).parse(request.body);
    response.json(await updateLastSeen(chatId, input.userId, input.messageId));
  } catch (error) {
    next(error);
  }
});

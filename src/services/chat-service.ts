import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { firestore } from "../lib/firestore.js";
import { prisma } from "../lib/prisma.js";

const chatDocument = (chatId: string) => firestore.collection("chats").doc(chatId);
const chatPairKey = (userAId: string, userBId: string) =>
  [userAId.toLowerCase(), userBId.toLowerCase()].sort().join(":");

export async function createOrGetChat(userAId: string, userBId: string) {
  const pairKey = chatPairKey(userAId, userBId);
  const [userA, userB] = await Promise.all([
    prisma.user.findUnique({ where: { id: userAId }, select: { id: true } }),
    prisma.user.findUnique({ where: { id: userBId }, select: { id: true } }),
  ]);
  if (!userA || !userB) {
    throw Object.assign(new Error("Both users must exist before creating a chat"), {
      statusCode: 404,
    });
  }

  const existingChat = await prisma.chat.findUnique({
    where: { pairKey },
    select: { id: true },
  });
  if (existingChat) return { chatId: existingChat.id };

  try {
    const chat = await prisma.chat.create({
      data: {
        pairKey,
        members: {
          create: [{ userId: userAId }, { userId: userBId }],
        },
      },
      select: { id: true },
    });
    return { chatId: chat.id };
  } catch (error) {
    // Concurrent create requests can race; re-read the chat before surfacing a failure.
    const racedChat = await prisma.chat.findUnique({
      where: { pairKey },
      select: { id: true },
    });
    if (racedChat) return { chatId: racedChat.id };
    throw error;
  }
}

async function ensureChatMember(chatId: string, userId: string) {
  const member = await prisma.chatMember.findUnique({
    where: { chatId_userId: { chatId, userId } },
    select: { userId: true },
  });
  if (!member) {
    throw Object.assign(new Error("User is not a member of this chat"), { statusCode: 403 });
  }
}

export async function sendMessage(chatId: string, senderId: string, text: string) {
  const chat = await prisma.chat.findUnique({ where: { id: chatId }, select: { id: true } });
  if (!chat) throw Object.assign(new Error("Chat not found"), { statusCode: 404 });
  await ensureChatMember(chatId, senderId);

  const messageRef = chatDocument(chatId).collection("messages").doc();
  const createdAt = Timestamp.now();
  const message = {
    id: messageRef.id,
    chatId,
    senderId,
    text,
    createdAt,
  };
  await messageRef.create(message);
  return { ...message, createdAt: createdAt.toDate().toISOString() };
}

export async function getMessages(chatId: string, limit: number) {
  const chat = await prisma.chat.findUnique({ where: { id: chatId }, select: { id: true } });
  if (!chat) throw Object.assign(new Error("Chat not found"), { statusCode: 404 });
  const snapshot = await chatDocument(chatId)
    .collection("messages")
    .orderBy("createdAt", "desc")
    .limit(limit)
    .get();

  return snapshot.docs
    .map((document) => {
      const data = document.data();
      if (
        typeof data.senderId !== "string" ||
        typeof data.text !== "string" ||
        !(data.createdAt instanceof Timestamp)
      ) {
        throw new Error(`Message ${document.id} has an invalid Firestore document shape`);
      }
      const createdAt = data.createdAt;
      return {
        id: document.id,
        chatId,
        senderId: data.senderId,
        text: data.text,
        createdAt: createdAt.toDate().toISOString(),
      };
    })
    .reverse();
}

export async function markMessageRead(chatId: string, messageId: string, userId: string) {
  const chat = await prisma.chat.findUnique({ where: { id: chatId }, select: { id: true } });
  if (!chat) throw Object.assign(new Error("Chat not found"), { statusCode: 404 });
  await ensureChatMember(chatId, userId);

  const messageRef = chatDocument(chatId).collection("messages").doc(messageId);
  const receiptRef = messageRef.collection("readReceipts").doc(userId);
  await firestore.runTransaction(async (transaction) => {
    const message = await transaction.get(messageRef);
    if (!message.exists) {
      throw Object.assign(new Error("Message not found"), { statusCode: 404 });
    }
    transaction.set(
      receiptRef,
      { userId, readAt: FieldValue.serverTimestamp() },
      { merge: true },
    );
  });
  return { messageId, userId, read: true };
}

export async function updateLastSeen(chatId: string, userId: string, messageId: string) {
  const chat = await prisma.chat.findUnique({ where: { id: chatId }, select: { id: true } });
  if (!chat) throw Object.assign(new Error("Chat not found"), { statusCode: 404 });
  await ensureChatMember(chatId, userId);

  const messageRef = chatDocument(chatId).collection("messages").doc(messageId);
  const lastSeenRef = chatDocument(chatId).collection("lastSeen").doc(userId);
  await firestore.runTransaction(async (transaction) => {
    const message = await transaction.get(messageRef);
    if (!message.exists) {
      throw Object.assign(new Error("Message not found"), { statusCode: 404 });
    }
    transaction.set(lastSeenRef, {
      userId,
      messageId,
      updatedAt: FieldValue.serverTimestamp(),
    });
  });
  return { userId, messageId };
}

export async function listUserChats(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
  if (!user) throw Object.assign(new Error("User not found"), { statusCode: 404 });
  return prisma.chat.findMany({
    where: { members: { some: { userId } } },
    select: {
      id: true,
      createdAt: true,
      members: { select: { userId: true } },
    },
    orderBy: { createdAt: "desc" },
  });
}

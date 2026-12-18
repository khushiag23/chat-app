# Chat Backend

A Node.js and strict TypeScript REST API with PostgreSQL/Prisma for users and chat membership, and Firebase Firestore for messages, per-message read receipts, and last-seen pointers.

## Requirements

- Node.js 24.12+
- PostgreSQL
- A Firebase project with Firestore enabled and a service account

## Setup

1. Install dependencies:

   ```sh
   npm install
   ```

2. Copy `.env.example` to `.env` and set your PostgreSQL connection string and Firebase Admin service-account values. Keep `.env` private.
3. Generate the Prisma client and create the PostgreSQL schema:

   ```sh
   npm run db:generate
   npm run db:migrate -- --name init
   ```

4. Create user records in the `users` table before using chat endpoints. Run `npm run db:studio` to add users; user registration and authentication are intentionally outside this API's scope.
5. Start the server:

   ```sh
   npm run dev
   ```

The default server port is `3000`. `GET /health` reports service readiness.

## API

All IDs for users and chats are UUIDs. The user IDs passed to endpoints must already exist in PostgreSQL.
The database enforces one chat per unordered pair of users, including concurrent create requests.

### Create or get a 1:1 chat

`POST /chat/create`

```json
{ "userAId": "UUID", "userBId": "UUID" }
```

Returns `{ "chatId": "UUID" }`. A chat is returned if one already exists for the exact pair.

### Send a message

`POST /chat/:chatId/message/send`

```json
{ "senderId": "UUID", "text": "Hello" }
```

Returns the stored message with its Firestore timestamp as an ISO string. Only chat members may send.

### Get messages

`GET /chat/:chatId/messages?limit=50`

Returns `{ "messages": [...] }` ordered oldest to newest. The limit defaults to 50 and is capped at 100.

### Mark a message read

`POST /chat/:chatId/message/:messageId/read`

```json
{ "userId": "UUID" }
```

Stores an idempotent read receipt under the message's `readReceipts/{userId}` subcollection.

### Update last seen

`POST /chat/:chatId/lastseen`

```json
{ "userId": "UUID", "messageId": "FIRESTORE_MESSAGE_ID" }
```

Stores each member's last-seen message and update timestamp under the chat's `lastSeen/{userId}` subcollection.

### List a user's chats

`GET /user/:userId/chats`

Returns `{ "chats": [...] }` including each chat's ID, creation time, and member IDs.

## Firestore layout

```text
chats/{chatId}/messages/{messageId}
chats/{chatId}/messages/{messageId}/readReceipts/{userId}
chats/{chatId}/lastSeen/{userId}
```

Messages are queried by `createdAt` in descending order and returned chronologically. Configure Firestore security rules to deny client-side access if this service is intended to be the only access path; Firebase Admin uses privileged server credentials.

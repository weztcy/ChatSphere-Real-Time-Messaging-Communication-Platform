# ChatSphere — API Documentation

ChatSphere is a **Real-Time Messaging & Communication Platform** built with **Node.js (ESM)**, **Express 5.1**, **Socket.IO 4.8** (with `@socket.io/redis-adapter`), **MongoDB 8.0** (Replica Set `rs0`, **Mongoose 8.19** for multi-document transactions), and **Redis 7** (`ioredis`) for rate limiting, presence, typing indicators, and Socket.IO pub/sub.

The backend runs by default on port **`:4183`** (`PORT=4183`), serving the REST API under the `/api` prefix and real-time WebSockets via Socket.IO on the same origin.

---

## 1. General Information & Base URL

| Environment | Base URL | Description |
| :--- | :--- | :--- |
| **Backend Direct (Local / Docker)** | `http://localhost:4183` | Express + Socket.IO server (`PORT=4183`) |
| **Frontend / App Origin** | `http://localhost:5183` | Frontend origin (`APP_ORIGIN=http://localhost:5183`), also proxies `/api` & `/socket.io` |
| **REST API Prefix** | `/api` | All HTTP REST endpoints reside under `/api/*` |
| **WebSocket (Socket.IO)** | `ws://localhost:4183/socket.io/` | `websocket` transport only |

### Request & Response Format
- **Request Content-Type**:
  - `application/json` (maximum payload limit of **64 KB** in `express.json({ limit: '64kb' })`).
  - `multipart/form-data` specifically for `POST /api/files` (default file size limit of **10 MB** via `MAX_FILE_MB`, maximum 1 file and 3 text fields).
- **Response Content-Type**: `application/json` (except `GET /api/files/:id` which streams binary files with detected MIME, `Content-Security-Policy: default-src 'none'; sandbox`, and `X-Content-Type-Options: nosniff`).
- **Timestamp Format**: ISO 8601 UTC (Mongoose `timestamps: true`, example: `2026-11-27T07:22:53.000Z`).
- **ID Type**: 24-character hexadecimal MongoDB ObjectId (`^[a-f0-9]{24}$`), serialized as the `id` field (`_id` and `__v` are stripped by `toJSON` transform). Message sending uses a **UUID** `clientMessageId` for idempotency.
- **Response Headers**: `Cache-Control: no-store` on all REST API endpoints (and `Cache-Control: private, no-store` on `/api/files/:id`), plus `helmet()` security headers.

---

## 2. Authentication & Authorization

### 2.1 Authentication Mechanism
ChatSphere uses an **Opaque Session Cookie (`cs_session`)**:
- When `POST /api/auth/register` or `POST /api/auth/login` succeeds, the server generates a random 32-byte base64url token (`randomToken()`), stores its SHA-256 hash in the `sessions` collection with a **30-day** expiration (`SESSION_DAYS=30`), and sets the `cs_session` cookie (`httpOnly: true`, `sameSite: 'lax'`, `path: '/'`, `secure` according to `COOKIE_SECURE`).
- The `auth` middleware reads `req.cookies.cs_session`, verifies the hash in `Session` (`revokedAt: null`, `expiresAt > now`), and ensures the account status is not `suspended` or `disabled`. `lastActivity` is updated at most every 60 seconds.
- On `POST /api/auth/logout`, `DELETE /api/auth/sessions/:id`, `POST /api/auth/sessions/revoke-others`, and `POST /api/auth/reset-password`, the session is marked `revokedAt` and Socket.IO connections in the `session:<id>` or `user:<id>` rooms are immediately disconnected (`disconnectSockets(true)`).
- **Origin Guard**: For all HTTP methods other than `GET`, `HEAD`, and `OPTIONS`, the `originGuard` middleware requires the `Origin` header to exactly match `APP_ORIGIN` (`http://localhost:5183`); otherwise, it rejects with `403`.

### 2.2 Role & Account Status Table (RBAC)

**A. Platform Role (`user.role`)**

| Role | Access Scope |
| :--- | :--- |
| `user` | Standard user role: profile, user search, blocking, friendships, private & group conversations, file upload/download, content reporting, and personal notifications. |
| `admin` | All `user` privileges plus access to `/api/admin/*` (view report list, update report status, execute moderation actions `warn`/`restrict`/`suspend`/`disable`/`restore`, view moderation audit logs). `admin` accounts cannot be moderated through the admin panel (`403`). |

**B. Account Status (`user.status`)**

| Status | Impact on API |
| :--- | :--- |
| `active` | Full normal access according to role. |
| `restricted` | Can still log in and read data, but **blocked (`403`)** from sending messages, sending friend requests, creating new conversations, and uploading files. |
| `suspended` / `disabled` | Cannot log in (`403`); all active sessions are immediately revoked upon moderation, and `auth` middleware rejects access (`403`). |

**C. Group Member Role (`conversation.members[].role`)**

| Group Role | Access Rights in Group Conversations |
| :--- | :--- |
| `admin` | Update group info & avatar (`PATCH /group`), invite members (`POST /members`), promote/demote/remove members (`PATCH /members/:uid`), and leave the group (another admin must remain if other members are still present). |
| `member` | Read & send messages, mark receipts, update personal settings (`archived`/`muted`/`hidden`), view group event history, and `leave` the group. |

---

## 3. Standard Response Format & Error Handling

### 3.1 Success Response Patterns
- **Single resource**: Direct JSON object (e.g., `{"user": {...}}`, message object, or `{"ok": true}`).
- **List / Collection**: Direct JSON array (`[...]`), such as in `GET /api/conversations`, `GET /api/friends`, `GET /api/notifications`, `GET /api/admin/reports`.
- **Cursor / Sequence Pagination (`GET /api/conversations/:id/messages`)**:
  ```json
  {
    "messages": [ ... ],
    "hasMore": true,
    "latestSeq": 120
  }
  ```

### 3.2 Error Response Pattern
The global error handler in `app.js` returns a uniform format:
```json
{
  "error": "Error message"
}
```
For `>= 500` errors, the original message is logged to the Pino logger and the client response is sanitized to `"Terjadi kesalahan server. Silakan coba kembali."`.

### 3.3 HTTP Status Code Table

| Status Code | Usage in ChatSphere |
| :--- | :--- |
| `200 OK` | Successful `GET`, `PATCH`, `DELETE`, `POST /logout`, `POST /receipts`, etc. requests. |
| `201 Created` | Registration (`POST /api/auth/register`), friend request (`POST /api/friends`), create conversation (`POST /api/conversations`), send message (`POST /api/conversations/:id/messages`), upload file (`POST /api/files`), create report (`POST /api/reports`). |
| `400 Bad Request` | Zod validation failed, invalid Mongoose `CastError` ID, file exceeded size limit / disallowed type (`MulterError` / `LIMIT_FILE_SIZE`), 100-member group limit, delete-for-everyone time limit (> 15 minutes), or expired reset token. |
| `401 Unauthorized` | Missing / invalid / revoked / expired `cs_session` cookie, or invalid login credentials. |
| `403 Forbidden` | `Origin` header does not match `APP_ORIGIN`, account status `restricted`/`suspended`/`disabled`, not a conversation member, not a group/system admin, blocked, or privacy settings restrict contact. |
| `404 Not Found` | Endpoint not found, or user/conversation/message/file/report/session does not exist or is not visible to the user (`clearedSeq`/`hiddenFor`/`deletedAt`). |
| `409 Conflict` | MongoDB unique constraint duplicate (`code 11000`: email, username, friend request, block) or `clientMessageId` reused in a different conversation. |
| `429 Too Many Requests` | Exceeded Redis rate limiter (includes `Retry-After` header in seconds). |
| `500 Internal Server Error` | Unexpected server/database error. |
| `503 Service Unavailable` | MongoDB not connected or Redis not responding `PONG` on `GET /api/health`. |

---

## 4. Endpoint Summary (Quick Reference)

| Module | Method | Endpoint | Auth / Role | Description |
| :--- | :--- | :--- | :--- | :--- |
| **System** | `GET` | `/api/health` | Public | Check MongoDB and Redis health |
| **Auth & Sessions** | `POST` | `/api/auth/register` | Public (20/hr) | Register a new user account |
| **Auth & Sessions** | `POST` | `/api/auth/login` | Public (30/15m) | Log in and create session cookie |
| **Auth & Sessions** | `GET` | `/api/auth/me` | Session | Current user profile, `sessionId`, and `policy` |
| **Auth & Sessions** | `POST` | `/api/auth/logout` | Session | Log out, revoke session & disconnect this session's socket |
| **Auth & Sessions** | `GET` | `/api/auth/sessions` | Session | List device session history (max 100) |
| **Auth & Sessions** | `DELETE` | `/api/auth/sessions/:id` | Session | Revoke a specific session & disconnect its socket |
| **Auth & Sessions** | `POST` | `/api/auth/sessions/revoke-others` | Session | Revoke all other sessions except the active one |
| **Auth & Sessions** | `POST` | `/api/auth/forgot-password` | Public (5/15m) | Send password recovery link email |
| **Auth & Sessions** | `POST` | `/api/auth/reset-password` | Public (10/15m) | Reset password with token |
| **Users & Blocks** | `PATCH` | `/api/users/me` | Session | Update profile (`displayName`, `bio`, `avatarId`, `privacy`) |
| **Users & Blocks** | `GET` | `/api/users/search` | Session | Search active `discoverable` users |
| **Users & Blocks** | `GET` | `/api/users/blocks` | Session | List blocked users |
| **Users & Blocks** | `POST` | `/api/users/:id/block` | Session | Block user & remove pending friend requests |
| **Users & Blocks** | `DELETE` | `/api/users/:id/block` | Session | Unblock user |
| **Users & Blocks** | `GET` | `/api/users/:id` | Session | View user's public profile per privacy settings |
| **Friendships** | `GET` | `/api/friends` | Session | List friendships (`pending` & `accepted`) |
| **Friendships** | `POST` | `/api/friends` | Session (`active`, 30/hr) | Send friend request |
| **Friendships** | `PATCH` | `/api/friends/:id` | Session | Friendship action: `accept`, `reject`, `cancel`, `remove` |
| **Conversations** | `GET` | `/api/conversations` | Session | List active conversations (not `hidden`) |
| **Conversations** | `POST` | `/api/conversations` | Session (`active`, 30/10m) | Create/open `private` conversation or create `group` |
| **Conversations** | `GET` | `/api/conversations/search` | Session | Search message text across joined conversations |
| **Conversations** | `GET` | `/api/conversations/:id` | Session (Member) | Summary details of one conversation |
| **Conversations** | `PATCH` | `/api/conversations/:id/settings` | Session (Member) | Set `archived`, `muted`, `hidden` (clear chat) |
| **Conversations** | `GET` | `/api/conversations/:id/messages` | Session (Member) | Fetch messages (`before`/`after`/`around` pagination) |
| **Conversations** | `POST` | `/api/conversations/:id/messages` | Session (`active`, 120/m) | Send text/attachment message (idempotent via UUID) |
| **Conversations** | `POST` | `/api/conversations/:id/receipts` | Session (Member) | Mark messages as `delivered` and/or `read` |
| **Conversations** | `DELETE` | `/api/conversations/:id/messages/:mid` | Session (Member) | Delete message for self or for everyone |
| **Conversations** | `PATCH` | `/api/conversations/:id/group` | Group `admin` | Update group `title`, `description`, `avatarId` |
| **Conversations** | `POST` | `/api/conversations/:id/members` | Group `admin` | Add new member to group (max 100) |
| **Conversations** | `PATCH` | `/api/conversations/:id/members/:uid` | Group `admin` / Self | `promote`, `demote`, `remove`, or `leave` group |
| **Conversations** | `GET` | `/api/conversations/:id/events` | Session (Member) | Group membership event history (max 100) |
| **Files & Media** | `POST` | `/api/files` | Session (`active`, 40/hr) | Upload message attachment, avatar, or group avatar |
| **Files & Media** | `GET` | `/api/files/:id` | Session (Authorized) | Download / display authorized file |
| **Notifications** | `GET` | `/api/notifications` | Session | List user notifications (max 50, `before` cursor) |
| **Notifications** | `POST` | `/api/notifications/read` | Session | Mark all notifications as read |
| **Moderation** | `POST` | `/api/reports` | Session (5/hr) | Submit abuse report (+ optional message evidence) |
| **Moderation** | `GET` | `/api/admin/reports` | Platform `admin` | List moderation reports (filter `status`, `before`) |
| **Moderation** | `PATCH` | `/api/admin/reports/:id` | Platform `admin` | Change report status (`new`/`reviewing`/`actioned`/`closed`) |
| **Moderation** | `POST` | `/api/admin/reports/:id/actions` | Platform `admin` | Execute moderation (`warn`/`restrict`/`suspend`/`disable`/`restore`) |
| **Moderation** | `GET` | `/api/admin/audit` | Platform `admin` | List 100 latest moderation audit logs |

---

## 5. Endpoint Details by Module

### 5.1 System & Health

#### `GET /api/health`
- **Description & Business Behavior**: Checks MongoDB (`readyState === 1`) and Redis (`PING === 'PONG'`) connection statuses.
- **Access**: Public.
- **Success Response (`200 OK`)**: `{"status": "ok", "service": "ChatSphere API"}`
- **Error Response (`503 Service Unavailable`)**: `{"status": "unavailable", "service": "ChatSphere API"}`

---

### 5.2 Authentication & Session Management

#### `POST /api/auth/register`
- **Description & Business Behavior**: Registers a new account with `role: "user"` and `status: "active"`, creates a `cs_session` cookie, and records an `auth.register` audit. Rate-limited at `20` req/hour per IP.
- **Access**: Public (`Origin` header matching `APP_ORIGIN` required).
- **Request Body**:

| Name | Type | Required | Validation / Rules | Description |
| :--- | :--- | :--- | :--- | :--- |
| `email` | string | Yes | Valid email format, max 254 chars, unique (lowercased) | Account email |
| `password` | string | Yes | 10–128 chars, must include lowercase, uppercase, and number | Password |
| `displayName` | string | Yes | Trim, 2–60 characters | Display name |
| `username` | string | Yes | Lowercase, regex `^[a-z][a-z0-9_]{2,29}$` (3–30 chars), unique | Unique username |

- **Success Response (`201 Created`)**:
  ```json
  {
    "user": {
      "id": "6746c1...",
      "username": "budi_s",
      "displayName": "Budi Santoso",
      "bio": "",
      "avatarId": null,
      "email": "budi@example.com",
      "privacy": { "presence": "everyone", "lastSeen": "friends", "discoverable": true, "contact": "everyone", "notifications": true, "previews": true },
      "role": "user",
      "status": "active"
    }
  }
  ```
- **Error Responses**: `400 Bad Request`, `403 Forbidden`, `409 Conflict` (email/username already registered), `429 Too Many Requests`.

#### `POST /api/auth/login`
- **Description & Business Behavior**: Verifies email and password using `bcryptjs` (with dummy hash comparison to prevent timing attacks). Rejected with `403` if account is `suspended` or `disabled`. Creates a new device session and `cs_session` cookie. Limited to `30` req/15 min per IP.
- **Access**: Public.
- **Request Body**: `email` (valid email, max 254), `password` (1–128 characters).
- **Success Response (`200 OK`)**: `{"user": {...}}` (plus `Set-Cookie: cs_session=...`).
- **Error Responses**: `401 Unauthorized`, `403 Forbidden`, `429 Too Many Requests`.
- **Example `curl`**:
  ```bash
  curl -i -c cookies.txt -X POST http://localhost:4183/api/auth/login \
    -H "Content-Type: application/json" \
    -H "Origin: http://localhost:5183" \
    -d '{"email":"admin@chatsphere.local","password":"Password!123"}'
  ```

#### `GET /api/auth/me`
- **Description & Business Behavior**: Retrieves the active user's profile, current `sessionId`, and application policy (`maxFileMB`, `deleteMinutes`).
- **Access**: Authenticated (`auth`).
- **Success Response (`200 OK`)**: `{"user": {...}, "sessionId": "...", "policy": {"maxFileMB": 10, "deleteMinutes": 15}}`.

#### `POST /api/auth/logout`
- **Description & Business Behavior**: Marks `revokedAt` on the current session, disconnects WebSocket connections in the `session:<id>` room, clears the `cs_session` cookie, and records a `session.logout` audit.
- **Access**: Authenticated (`auth`).
- **Success Response (`200 OK`)**: `{"ok": true}`

#### `GET /api/auth/sessions`
- **Description & Business Behavior**: Retrieves up to 100 login session history entries belonging to the user (newest first), complete with a `current: boolean` field.
- **Access**: Authenticated (`auth`).
- **Success Response (`200 OK`)**: Array of `Session` objects + `current`.

#### `DELETE /api/auth/sessions/:id`
- **Description & Business Behavior**: Revokes a specific session belonging to the user, disconnects WebSockets on that session, and records a `session.revoke` audit.
- **Access**: Authenticated (`auth`).
- **Success Response (`200 OK`)**: `{"ok": true}`
- **Error Responses**: `400 Bad Request` (invalid ID), `404 Not Found`.

#### `POST /api/auth/sessions/revoke-others`
- **Description & Business Behavior**: Revokes all other active sessions belonging to the user except the one currently in use, disconnects those sessions' sockets, and records a `session.revokeOthers` audit.
- **Access**: Authenticated (`auth`).
- **Success Response (`200 OK`)**: `{"ok": true}`

#### `POST /api/auth/forgot-password`
- **Description & Business Behavior**: If the email is registered, creates a recovery token valid for **30 minutes**, sends an email to `SMTP_HOST:SMTP_PORT` containing `${APP_ORIGIN}/?reset=<token>`, and records an `auth.resetRequested` audit. Limited to `5` req/15 min per IP.
- **Access**: Public.
- **Request Body**: `{"email": "user@example.com"}`
- **Success Response (`200 OK`)**: `{"message": "Jika email terdaftar, tautan pemulihan akan dikirim. Periksa kotak masuk Anda."}`

#### `POST /api/auth/reset-password`
- **Description & Business Behavior**: Verifies the single-use token inside a MongoDB transaction, updates `passwordHash`, revokes all active sessions belonging to the user, disconnects all `user:<id>` WebSockets, clears the session cookie, and records an `auth.passwordReset` audit. Limited to `10` req/15 min per IP.
- **Access**: Public.
- **Request Body**: `token` (30–100 characters), `password` (10–128 characters, lowercase+uppercase+number).
- **Success Response (`200 OK`)**: `{"message": "Kata sandi diperbarui. Silakan login."}`
- **Error Responses**: `400 Bad Request` (`Tautan pemulihan tidak valid atau sudah kedaluwarsa.`).

---

### 5.3 Users, Privacy, Blocks & Friendships

#### `PATCH /api/users/me`
- **Description & Business Behavior**: Updates the user's profile and privacy preferences. If `avatarId` is provided, validates that the attachment exists in the database with `kind: "avatar"` and belongs to the user. Emits Socket.IO `profile:changed` to self as well as `conversations:changed` and `contacts:changed` to all active conversation partners. Records a `profile.update` audit.
- **Access**: Authenticated (`auth`).
- **Request Body**:

| Name | Type | Required | Validation / Rules | Description |
| :--- | :--- | :--- | :--- | :--- |
| `displayName` | string | No | Trim, 2–60 characters | Display name |
| `bio` | string | No | Trim, max 300 characters | Short bio |
| `avatarId` | string/null | No | Own `kind:"avatar"` attachment ObjectId or `null` | Profile picture ID |
| `privacy.presence` | string | No | `"everyone"`, `"friends"`, `"nobody"` | Who can see online status |
| `privacy.lastSeen` | string | No | `"everyone"`, `"friends"`, `"nobody"` | Who can see `lastSeen` |
| `privacy.contact` | string | No | `"everyone"`, `"friends"`, `"nobody"` | Who can contact/invite |
| `privacy.discoverable` | boolean | No | Boolean | Appear in `/api/users/search` results |
| `privacy.notifications` | boolean | No | Boolean | Receive new message notifications |
| `privacy.previews` | boolean | No | Boolean | Show message snippet in notifications |

- **Success Response (`200 OK`)**: Full user profile object (`publicUser(user, user.id)`).

#### `GET /api/users/search`
- **Description & Business Behavior**: Searches users by `displayName` or `username` (case-insensitive regex, max 30 results). Excludes self, accounts with `privacy.discoverable: false`, non-`active` accounts, and mutually blocked accounts.
- **Access**: Authenticated (`auth`).
- **Query Parameters**: `q` (string, required, trimmed 1–80 characters).
- **Success Response (`200 OK`)**: Array of `publicUser` objects.

#### `GET /api/users/blocks`
- **Description & Business Behavior**: Retrieves the list of accounts currently blocked by the user.
- **Access**: Authenticated (`auth`).
- **Success Response (`200 OK`)**: Array `[{"id": "<blockId>", "user": {...}}]`.

#### `POST /api/users/:id/block`
- **Description & Business Behavior**: Blocks the target user (upsert into `blocks`), removes `pending` friend requests between both users, records a `user.block` audit, and emits `contacts:changed` / `conversations:changed` events.
- **Access**: Authenticated (`auth`).
- **Success Response (`200 OK`)**: `{"ok": true}`
- **Error Responses**: `400 Bad Request` (blocking self or non-existent account).

#### `DELETE /api/users/:id/block`
- **Description & Business Behavior**: Unblocks the target user, records a `user.unblock` audit, and emits `conversations:changed` to both parties.
- **Access**: Authenticated (`auth`).
- **Success Response (`200 OK`)**: `{"ok": true}`

#### `GET /api/users/:id`
- **Description & Business Behavior**: Retrieves a user's public information by `id`. Visibility of `online` and `lastSeen` fields is filtered based on the target's privacy settings and block/friendship status.
- **Access**: Authenticated (`auth`).
- **Success Response (`200 OK`)**: `publicUser` object.
- **Error Responses**: `400 Bad Request`, `404 Not Found`.

#### `GET /api/friends`
- **Description & Business Behavior**: Retrieves all friendship relations (`pending` and `accepted`) belonging to the user, complete with an `incoming: boolean` flag and the other party's profile (`user`).
- **Access**: Authenticated (`auth`).
- **Success Response (`200 OK`)**: Array of `Friendship` relations.

#### `POST /api/friends`
- **Description & Business Behavior**: Sends a friend request to `userId`. Ensures sender account is `active` (`403` if `restricted`), target is valid & active, not mutually blocked, and `target.privacy.contact` permits it. Creates a notification for the recipient, emits `notification` and `contacts:changed` events, and records a `friend.request` audit. Limited to `30` req/hour per user.
- **Access**: Authenticated (`auth`, status `active`).
- **Request Body**: `{"userId": "<24-hex-id>"}`
- **Success Response (`201 Created`)**: `Friendship` object.
- **Error Responses**: `400 Bad Request`, `403 Forbidden`, `404 Not Found`, `409 Conflict` (already friends/pending), `429 Too Many Requests`.

#### `PATCH /api/friends/:id`
- **Description & Business Behavior**: Manages friendship requests/relations:
  - `accept`: `recipientId` only while status is `pending` (and not mutually blocked).
  - `reject`: `recipientId` only while status is `pending` (deletes document).
  - `cancel`: `requesterId` only while status is `pending` (deletes document).
  - `remove`: either party while status is `accepted` (deletes friendship).
  Emits `contacts:changed` to both parties and records a `friend.<action>` audit.
- **Access**: Authenticated (`auth`, either party of the relation).
- **Request Body**: `{"action": "accept" | "reject" | "cancel" | "remove"}`
- **Success Response (`200 OK`)**: `{"ok": true}`
- **Error Responses**: `403 Forbidden`, `404 Not Found`.

---

### 5.4 Conversations, Messages & Groups

#### `GET /api/conversations`
- **Description & Business Behavior**: Retrieves the list of conversations the user participates in (`leftAt: null` and `hidden != true`), sorted by most recent `lastMessageAt`. Each item includes `members`, personal `settings`, `unread` count, `seq`, and `lastMessage`.
- **Access**: Authenticated (`auth`).
- **Success Response (`200 OK`)**: Array of `conversationSummary` objects.

#### `POST /api/conversations`
- **Description & Business Behavior**: Opens or creates a new conversation (`status: "active"` required).
  - If `type: "private"`: validates `contactAllowed`, then finds or creates a unique private conversation based on the user pair's `privateKey` (idempotent; if previously `hidden` by the caller, the `hidden` flag is cleared).
  - If `type: "group"`: creates a group conversation with the creator as `admin` and up to 99 initial members (`userIds` validated with `contactAllowed`).
  Emits `conversations:changed` and records a `conversation.create` audit. Limited to `30` req/10 min per user.
- **Access**: Authenticated (`auth`, status `active`).
- **Request Body** (Discriminated union on `type`):

| Name | Type | Required | Validation / Rules | Description |
| :--- | :--- | :--- | :--- | :--- |
| `type` | string | Yes | `"private"` or `"group"` | Conversation type |
| `userId` | string | Conditional | Required if `type == "private"`, 24-hex ObjectId | Recipient user ID |
| `title` | string | Conditional | Required if `type == "group"`, trim 2–80 chars | Group name |
| `userIds` | string[] | No | `group` only, max 99 ObjectIds | Initial member list |

- **Success Response (`201 Created`)**: `conversationSummary` object.

#### `GET /api/conversations/search`
- **Description & Business Behavior**: Searches message content (non-deleted `text`, case-insensitive regex, max 50 results) across all of the user's active conversations or limited to a single `conversationId`, while respecting `visibleFrom`, `clearedSeq`, and `hiddenFor`.
- **Access**: Authenticated (`auth`).
- **Query Parameters**: `q` (string, required, 1–100 chars), `conversationId` (ObjectId, optional), `before` (positive integer, optional — validated in query schema).
- **Success Response (`200 OK`)**: Array of serialized message objects.

#### `GET /api/conversations/:id`
- **Description & Business Behavior**: Retrieves summary details of a single conversation if the user is an active member (`leftAt: null`).
- **Access**: Active conversation member.
- **Success Response (`200 OK`)**: `conversationSummary` object.

#### `PATCH /api/conversations/:id/settings`
- **Description & Business Behavior**: Updates personal conversation settings for the current member: `archived`, `muted`, or `hidden`. If `hidden: true`, `clearedSeq` and `readSeq` are automatically set to `c.seq` so old history is cleared for that user. Emits `conversations:changed` to the current user.
- **Access**: Active conversation member.
- **Request Body**: `archived` (boolean, optional), `muted` (boolean, optional), `hidden` (boolean, optional).
- **Success Response (`200 OK`)**: `{"ok": true}`

#### `GET /api/conversations/:id/messages`
- **Description & Business Behavior**: Retrieves message history visible to the member (`seq > max(visibleFrom, clearedSeq)` and not in `hiddenFor`), supporting `before`, `after`, or jumping around a specific message (`around` ± 20 `seq`), returned in ascending order by `seq`.
- **Access**: Active conversation member.
- **Query Parameters**:

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `before` | integer | - | Fetch messages with `seq < before` |
| `after` | integer | - | Fetch messages with `seq > after` (ascending order) |
| `around` | string (ObjectId) | - | Fetch messages around ±20 `seq` from target message ID |
| `limit` | integer | `40` | Message count (`1`–`100`) |

- **Success Response (`200 OK`)**: `{"messages": [...], "hasMore": false, "latestSeq": 42}`.

#### `POST /api/conversations/:id/messages`
- **Description & Business Behavior**: Sends a message to a conversation via HTTP REST (uses the same service as the WebSocket `message:send` event).
  - Ensures `active` account status, active membership, and `contactAllowed` for `private` conversations.
  - Supports idempotency via `(senderId, clientMessageId)`: if the UUID already succeeded in the same conversation, returns the stored message without duplication; if in another conversation -> `409`.
  - Validates up to 5 unused `attachmentIds` belonging to the sender in this conversation, increments `c.seq` in a MongoDB transaction, creates notifications for unmuted members, and emits `message:new` + `notification` via Socket.IO.
  - Limited to `120` req/min per user.
- **Access**: Active conversation member (`status: "active"`).
- **Request Body**:

| Name | Type | Required | Validation / Rules | Description |
| :--- | :--- | :--- | :--- | :--- |
| `clientMessageId` | string (UUID) | Yes | Valid UUID | Client message idempotency key |
| `text` | string | Conditional | Trim, max 5000 chars (required if `attachmentIds` is empty) | Message text body |
| `attachmentIds` | string[] | Conditional | Max 5 unique ObjectIds from `POST /api/files` | List of attachment IDs |

- **Success Response (`201 Created`)**: Serialized message object (complete with `sender`, `attachments`, `seq`, `receipts`).
- **Example `curl`**:
  ```bash
  curl -s -b cookies.txt -X POST http://localhost:4183/api/conversations/<CONV_ID>/messages \
    -H "Content-Type: application/json" \
    -H "Origin: http://localhost:5183" \
    -d '{"clientMessageId":"550e8400-e29b-41d4-a716-446655440000","text":"Hello everyone!"}'
  ```

#### `POST /api/conversations/:id/receipts`
- **Description & Business Behavior**: Marks a list of messages (`1`–`100` IDs) as `deliveredAt` (and `readAt` if `read: true`) for the current user. Updates the member's `readSeq` if `read: true` and emits `message:receipt` and `conversations:changed` events.
- **Access**: Active conversation member.
- **Request Body**: `messageIds` (array of 1–100 ObjectIds, required), `read` (boolean, default `false`).
- **Success Response (`200 OK`)**: `{"ok": true}`

#### `DELETE /api/conversations/:id/messages/:mid`
- **Description & Business Behavior**: Deletes a message:
  - If query `everyone=true`: sender only and within **`DELETE_FOR_ALL_MINUTES`** (default `15` minutes from `createdAt`). Clears `text`, sets `deletedAt`, and emits `message:deleted` to all active members.
  - If `everyone` is not `true`: adds the user to `hiddenFor` (delete for me) and emits `message:hidden` to that user.
  Records a `message.deleteEveryone` or `message.hide` audit.
- **Access**: Active conversation member (sender only for `everyone=true`).
- **Query Parameters**: `everyone` (`"true"` / optional).
- **Success Response (`200 OK`)**: `{"ok": true}`
- **Error Responses**: `400 Bad Request` (exceeded 15-minute limit), `403 Forbidden`, `404 Not Found`.

#### `PATCH /api/conversations/:id/group`
- **Description & Business Behavior**: Updates group `title`, `description`, or `avatarId` (`kind: "group-avatar"`), records a `group.update` group event, emits `conversations:changed`, and records a `group.update` audit.
- **Access**: Group members with `admin` role only.
- **Request Body**: `title` (trim 2–80 chars, optional), `description` (trim max 500 chars, optional), `avatarId` (ObjectId/`null`, optional).
- **Success Response (`200 OK`)**: `{"ok": true}`

#### `POST /api/conversations/:id/members`
- **Description & Business Behavior**: Adds a new member to the group (maximum **100** active members). Validates `contactAllowed` between admin and target. New members can only see messages after `c.seq` at the time of joining (`visibleFrom = c.seq`). Records a `member.join` event and `group.invite` audit.
- **Access**: Group members with `admin` role only.
- **Request Body**: `{"userId": "<24-hex-id>"}`
- **Success Response (`200 OK`)**: `{"ok": true}`
- **Error Responses**: `400 Bad Request` (group full >=100), `403 Forbidden`, `409 Conflict` (already a member).

#### `PATCH /api/conversations/:id/members/:uid`
- **Description & Business Behavior**: Manages group membership:
  - `promote` / `demote` / `remove`: only allowed by group `admin`.
  - `leave`: only allowed by the member themselves (`uid === req.user.id`).
  - Prohibits demoting or removing the last `admin` if other active members remain in the group (`400`).
  Records `member.<action>` event, `group.<action>` audit, and emits `conversations:changed`.
- **Access**: Group `admin` (or self for `leave`).
- **Request Body**: `{"action": "promote" | "demote" | "remove" | "leave"}`
- **Success Response (`200 OK`)**: `{"ok": true}`

#### `GET /api/conversations/:id/events`
- **Description & Business Behavior**: Retrieves up to the last 100 group events (info updates, member joins/leaves/promotions) in newest-first order.
- **Access**: Active conversation member.
- **Success Response (`200 OK`)**: Array of events `[{"action": "member.join", "actorId": "...", "userId": "...", "at": "..."}]`.

---

### 5.5 Files & Media

#### `POST /api/files`
- **Description & Business Behavior**: Uploads a single file using `multipart/form-data` (file field named `file`). Validates true content type via magic bytes (`file-type`) or valid UTF-8 for `.txt`/`.csv`.
  - Allowed types for `kind: "message"`: JPEG, PNG, WEBP, GIF, PDF, ZIP, DOCX, XLSX, PPTX, TXT, CSV.
  - Allowed types for `kind: "avatar"` and `"group-avatar"`: raster images only (JPEG, PNG, WEBP, GIF).
  - For `message` and `group-avatar`, `conversationId` is required and the user must be a member (or group admin for `group-avatar`).
  Limited to `40` uploads/hour per user and maximum size `MAX_FILE_MB` (default **10 MB**).
- **Access**: Authenticated (`auth`, status `active`).
- **Request Body (`multipart/form-data`)**:

| Field | Type | Required | Validation / Rules | Description |
| :--- | :--- | :--- | :--- | :--- |
| `file` | File | Yes | Max `MAX_FILE_MB` (10 MB), 1 file | Uploaded file |
| `kind` | string | No | `"message"` (default), `"avatar"`, `"group-avatar"` | File usage purpose |
| `conversationId` | string | Conditional | Required if `kind != "avatar"`, conversation ObjectId | Target conversation ID |

- **Success Response (`201 Created`)**:
  ```json
  {
    "id": "6746c2...",
    "originalName": "laporan.pdf",
    "mime": "application/pdf",
    "size": 245120
  }
  ```
- **Example `curl`**:
  ```bash
  curl -s -b cookies.txt -X POST http://localhost:4183/api/files \
    -H "Origin: http://localhost:5183" \
    -F "kind=message" \
    -F "conversationId=<CONV_ID>" \
    -F "file=@./dokumen.pdf"
  ```

#### `GET /api/files/:id`
- **Description & Business Behavior**: Serves an uploaded file after strict authorization checks:
  - `avatar`: accessible by the owner or users not blocked by the owner.
  - `group-avatar`: active members of that group only (`403` otherwise).
  - `message`: file must be attached to a message (`messageId != null`), message not deleted, and caller has access to that message.
  Images are served `inline`, while non-image files are served as `attachment` with sandbox CSP headers (`default-src 'none'; sandbox`).
- **Access**: Authenticated (`auth`) & authorized.
- **Success Response (`200 OK`)**: Binary file stream.
- **Error Responses**: `403 Forbidden`, `404 Not Found`.

---

### 5.6 Notifications, Reporting & Admin Moderation

#### `GET /api/notifications`
- **Description & Business Behavior**: Retrieves up to 50 of the user's latest notifications (supports cursor pagination `before` using notification ObjectId). Notifications automatically expire (TTL) after 90 days.
- **Access**: Authenticated (`auth`).
- **Query Parameters**: `before` (ObjectId, optional).
- **Success Response (`200 OK`)**: Array of `Notification` objects.

#### `POST /api/notifications/read`
- **Description & Business Behavior**: Marks all unread notifications belonging to the user as read (`readAt = now`) and emits `notifications:changed`.
- **Access**: Authenticated (`auth`).
- **Success Response (`200 OK`)**: `{"ok": true}`

#### `POST /api/reports`
- **Description & Business Behavior**: Creates an abuse report against another user (`reportedId != req.user.id`). If `messageId` is provided, the server verifies the reporter has permission to view the message, the message is not deleted, and the sender is `reportedId`, then stores an `evidence` snapshot (text, attachment names, timestamp). Records a `report.create` audit. Limited to `5` reports/hour per user.
- **Access**: Authenticated (`auth`).
- **Request Body**:

| Name | Type | Required | Validation / Rules | Description |
| :--- | :--- | :--- | :--- | :--- |
| `reportedId` | string | Yes | Valid user ObjectId (not self) | Reported account ID |
| `category` | string | Yes | `"spam"`, `"harassment"`, `"impersonation"`, `"unsafe-content"`, `"other"` | Violation category |
| `description` | string | Yes | Trim, 5–2000 characters | Report chronology/explanation |
| `messageId` | string | No | ObjectId of message sent by `reportedId` & visible to reporter | Evidence message ID |

- **Success Response (`201 Created`)**: `{"id": "...", "status": "new"}`

#### `GET /api/admin/reports`
- **Description & Business Behavior**: Retrieves up to 50 latest moderation reports enriched with the reported account's profile summary (`displayName`, `username`, `status`, `notice`).
- **Access**: Platform `admin` only (`auth` + `admin`).
- **Query Parameters**: `status` (`new` | `reviewing` | `actioned` | `closed`, optional), `before` (report ObjectId, optional).
- **Success Response (`200 OK`)**: Array of `Report` + `reported` objects.

#### `PATCH /api/admin/reports/:id`
- **Description & Business Behavior**: Updates a report's investigation status (`new`, `reviewing`, `actioned`, `closed`), sets `reviewedBy`, and records a `moderation.reportStatus` audit.
- **Access**: Platform `admin` only.
- **Request Body**: `{"status": "new" | "reviewing" | "actioned" | "closed"}`
- **Success Response (`200 OK`)**: Updated `Report` object.

#### `POST /api/admin/reports/:id/actions`
- **Description & Business Behavior**: Executes a moderation sanction against the reported account inside a MongoDB transaction (rejected `403` if target has `admin` role):
  - `warn`: account status unchanged, records `notice = reason`.
  - `restrict`: status becomes `restricted`.
  - `suspend`: status becomes `suspended` and all sessions are revoked + sockets disconnected.
  - `disable`: status becomes `disabled` and all sessions are revoked + sockets disconnected.
  - `restore`: status restored to `active`.
  Marks the report as `actioned`, records a `moderation.<action>` audit, sends a notification to the target, and emits `notification` and `profile:changed` events.
- **Access**: Platform `admin` only.
- **Request Body**:

| Name | Type | Required | Validation / Rules | Description |
| :--- | :--- | :--- | :--- | :--- |
| `action` | string | Yes | `"warn"`, `"restrict"`, `"suspend"`, `"disable"`, `"restore"` | Moderation action |
| `reason` | string | Yes | Trim, 5–1000 characters | Moderation reason (shown to user) |

- **Success Response (`200 OK`)**: `{"ok": true}`

#### `GET /api/admin/audit`
- **Description & Business Behavior**: Retrieves the 100 most recent moderation audit logs (`action` starting with `moderation.`).
- **Access**: Platform `admin` only.
- **Success Response (`200 OK`)**: Array of `AuditLog` objects.

---

## 6. Real-Time / WebSocket / SSE / Webhooks

ChatSphere uses **Socket.IO 4.8** with **Redis Adapter** (`@socket.io/redis-adapter`) and only permits the **`websocket`** transport (frame buffer limit **32 KB** / `32768` bytes).

### 6.1 Connection, Authentication & Heartbeat
- **Handshake Guard**: `allowRequest` verifies `req.headers.origin === APP_ORIGIN`.
- **Authentication**: The `cs_session` cookie from `socket.handshake.headers.cookie` is validated by `authenticate()`. If invalid, the connection is rejected with `"Sesi tidak valid."`.
- **Periodic Revalidation**: Every **15 seconds**, the server rechecks session validity; if revoked/expired, the socket is forcefully disconnected (`socket.disconnect(true)`).
- **Rooms**: Every connection automatically joins `user:<userId>` and `session:<sessionId>` rooms.
- **Presence & Heartbeat**: Upon connection and every **15 seconds**, the server updates the Redis sorted set `presence:<userId>` with a **45-second** TTL. A background sweep runs every **10 seconds** to update `user.lastSeen` and emit `presence` when all of a user's sockets go offline.

### 6.2 Client -> Server Events (with Acknowledgment)
Every client event revalidates the session, is rate-limited at **150 events / 10 seconds** per user, and invokes an acknowledgment callback `{ ok: true, data }` or `{ ok: false, error }`:

| Event Name | Client Payload | Description & Effects |
| :--- | :--- | :--- |
| `message:send` | `{ conversationId, clientMessageId (UUID), text?, attachmentIds? }` | Sends a message (same as `POST /api/conversations/:id/messages`). Ack returns the serialized message object. |
| `message:receipt` | `{ conversationId, messageIds (1–100 IDs), read? (bool) }` | Marks `deliveredAt` and/or `readAt` and emits `message:receipt`. |
| `typing` | `{ conversationId, active (bool) }` | Sets typing indicator in Redis (4-second TTL) and emits `typing` event to other active members (blocked `403` if private chat is blocked). |

### 6.3 Server -> Client Events

| Event Name | Target Room | Payload / Description |
| :--- | :--- | :--- |
| `message:new` | `user:<memberId>` | New serialized message object tailored to each recipient's privacy. |
| `message:receipt` | `user:<memberId>` | `{ id, conversationId, receipts: [{ userId, deliveredAt, readAt }] }`. |
| `message:deleted` | `user:<memberId>` | `{ id, conversationId }` (when message is deleted for everyone). |
| `message:hidden` | `user:<userId>` | `{ id, conversationId }` (when message is deleted for self). |
| `typing` | `user:<otherMemberId>` | `{ conversationId, active, userId, displayName, expiresAt }`. |
| `presence` | `user:<viewerId>` | `publicUser` object containing updated `online` / `lastSeen` status per privacy. |
| `notification` | `user:<userId>` | New `Notification` object. |
| `notifications:changed` | `user:<userId>` | Signal to refresh notification read status. |
| `profile:changed` | `user:<userId>` | Signal for profile / account moderation status updates. |
| `contacts:changed` | `user:<userId>` | Signal for friend list, block, or contact profile changes. |
| `conversations:changed` | `user:<memberId>` | Signal for conversation list/order/settings changes. |

*(ChatSphere does not use SSE or outbound Webhooks.)*

---

## 7. Rate Limiting, Security & Operational Notes

### 7.1 Rate Limiting (Redis Lua Script)
- **Global `/api`**: **1000 requests / 60 seconds** per IP.
- **Authentication**:
  - `POST /api/auth/register`: **20 req / 3600 seconds** per IP.
  - `POST /api/auth/login`: **30 req / 900 seconds** per IP.
  - `POST /api/auth/forgot-password`: **5 req / 900 seconds** per IP.
  - `POST /api/auth/reset-password`: **10 req / 900 seconds** per IP.
- **Authenticated Users (`byUser = true`)**:
  - `POST /api/friends`: **30 req / 3600 seconds** per user.
  - `POST /api/conversations`: **30 req / 600 seconds** per user.
  - `POST /api/conversations/:id/messages`: **120 req / 60 seconds** per user.
  - `POST /api/files`: **40 req / 3600 seconds** per user.
  - `POST /api/reports`: **5 req / 3600 seconds** per user.
  - **WebSocket Events**: **150 events / 10 seconds** per user.

### 7.2 Security & Operational Configuration
- **CORS & Origin Guard**: `cors({ origin: APP_ORIGIN, credentials: true })` combined with `originGuard`, which rejects non-GET/HEAD/OPTIONS requests with `Origin !== APP_ORIGIN` (`403`).
- **Payload & Upload Limits**: REST JSON body is capped at **64 KB**, WebSocket frames at **32 KB**, and `multipart/form-data` file uploads at **`MAX_FILE_MB`** (default **10 MB**) with magic-byte verification (`file-type`).
- **Production Cookie Guard**: In `NODE_ENV=production` mode, the application requires `COOKIE_SECURE=true` unless `ALLOW_LOCAL_HTTP=1` is set for local Docker environments.
- **MongoDB Automatic TTL**:
  - `Reset` tokens: expire automatically at `expiresAt` (`expireAfterSeconds: 0`, token valid for 30 minutes).
  - `Session`: cleaned up 30 days after `expiresAt` (`2592000` seconds).
  - `Notification`: **90-day** TTL (`7776000` seconds).
  - `AuditLog`: **365-day** TTL (`31536000` seconds).

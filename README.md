# ChatSphere - Real-Time Messaging & Communication Platform

![Project Banner](screenshots/banner.webp)

![Project Type](https://img.shields.io/badge/Project_Type-Full--Stack-blue)
![Primary Language](https://img.shields.io/badge/Primary_Language-JavaScript-yellow)
![Framework](https://img.shields.io/badge/Framework-React_%26_Express-orange)
![Runtime / Platform](https://img.shields.io/badge/Runtime_%2F_Platform-Node.js-green)
![Package Manager](https://img.shields.io/badge/Package_Manager-npm-red)
![Build Tool](https://img.shields.io/badge/Build_Tool-Vite-purple)
![Database](https://img.shields.io/badge/Database-MongoDB_%26_Redis-informational)
![Project Status](https://img.shields.io/badge/Project_Status-Production--Ready-success)
![Project Year](https://img.shields.io/badge/Project_Year-2026-blue)
![License](https://img.shields.io/badge/License-MIT-yellow)

## Project Overview

ChatSphere is a full-stack real-time messaging and communication platform engineered with React, Express, Socket.IO, MongoDB replica set transactions, and Redis. It addresses the core reliability and security challenges of modern web messaging—such as out-of-order delivery, duplicate retries, stale WebSocket room permissions, and unsafe file sharing—by combining monotonic per-conversation message sequencing, idempotent client message keys, HttpOnly session cookies, magic-byte attachment validation, and privacy-preserving trust-and-safety moderation workflows.

## Key Features

- **Real-Time Private & Group Messaging**: Instant bi-directional delivery over WebSocket-only Socket.IO with `@socket.io/redis-adapter` for multi-instance fan-out and automatic sequence-based HTTP catch-up after reconnect.
- **Transactional Ordering & Idempotency**: Multi-document MongoDB replica set transactions atomically increment per-conversation sequence counters (`seq`), enforce `(senderId, clientMessageId)` uniqueness for safe retries, and bind uploaded attachments.
- **Delivery & Viewport-Aware Read Receipts**: Distinguishes client-side `sending` and `failed` states from server-persisted `delivered` acknowledgments and intersection/focus-verified `read` receipts across private and group chats.
- **Presence & Typing Indicators**: Redis sorted-set socket leases with 15-second heartbeats, 45-second TTLs, and 10-second expiry sweeps alongside 4-second Redis-backed typing indicators filtered by per-user privacy rules.
- **Friends, Discovery & Granular Privacy**: Friend request workflows (`pending`, `accepted`, reject, cancel, unfriend), two-way account blocking, user search discoverability, and independent controls for online status, last seen, contact permissions, and notification previews.
- **Secure Private File & Media Sharing**: Content-sniffed uploads (`file-type` + strict UTF-8 text/CSV checks up to 10 MB, 5 attachments/message) stored outside the web root with UUID keys and streamed with `nosniff` and `Content-Security-Policy: default-src 'none'; sandbox`.
- **Group Administration & Lifecycle**: Role-based group management (`admin` and `member`, up to 100 members), join visibility boundaries (`visibleFrom`), per-user archiving, muting, chat clearing (`clearedSeq`), and last-admin protection invariants.
- **Device Session & Account Security**: Opaque 256-bit `HttpOnly` session cookies stored as SHA-256 digests, bcrypt (cost 12) password hashing, strict `Origin` header enforcement, SMTP password reset tokens, and instant cross-instance WebSocket disconnection upon session revocation.
- **Trust & Safety Moderation Console**: User abuse reporting with optional isolated message evidence snapshots, administrator report triage (`new`, `reviewing`, `actioned`, `closed`), account enforcement (`warn`, `restrict`, `suspend`, `disable`, `restore`), and immutable moderation audit logs.

## Tech Stack

| Category | Technology | Purpose |
| :--- | :--- | :--- |
| **Frontend UI** | React | Component-based single-page messaging workspace, contacts, settings, and moderation UI |
| **Frontend Build** | Vite | Fast local development server with `/api` and `/socket.io` proxy and production bundling |
| **Icons & Styling** | Lucide React & CSS | Clean vector iconography and responsive desktop/mobile layout styling |
| **Backend Runtime** | Node.js (ESM) | Asynchronous server runtime powering REST APIs, WebSocket handlers, and maintenance scripts |
| **Web Framework** | Express | Modular REST API routing, JSON parsing, error handling, and security middleware |
| **Real-Time Engine** | Socket.IO & Redis Adapter | WebSocket transport, `user:<id>`/`session:<id>` rooms, and cross-instance pub/sub event fan-out |
| **Primary Database** | MongoDB (Replica Set) & Mongoose | Persistent storage with multi-document ACID transactions, unique constraints, and TTL indexes |
| **Cache & Ephemeral Store** | Redis & ioredis | Sorted-set presence leases, typing TTL keys, Socket.IO pub/sub, and atomic Lua rate limiting |
| **Validation & Security** | Zod, Helmet, CORS, bcryptjs | Schema validation, HTTP security headers, exact-origin enforcement, and cost-12 password hashing |
| **File Handling** | Multer & file-type | Memory-buffered multipart uploads with magic-byte MIME verification |
| **Email Transport** | Nodemailer | SMTP delivery for single-use password reset links (tested locally with Mailpit) |
| **Reverse Proxy & Containers** | Nginx & Docker Compose | Production static serving, `/api` and `/socket.io` proxying, CSP headers, and multi-service orchestration |
| **Testing** | Node Test Runner, Supertest & Playwright | 16 backend integration scenarios across dual instances and end-to-end browser workflows |

## Application Architecture

ChatSphere separates static client delivery, REST/WebSocket request handling, transactional persistence, and ephemeral real-time state across four coordinated tiers. In development, Vite proxies `/api` and `/socket.io` to Express on port `4183`; in containerized production, Nginx serves the built React bundle while forwarding API and WebSocket upgrade traffic same-origin to keep `HttpOnly` `cs_session` cookies strictly scoped and `Origin`-validated. Every backend instance connects to a MongoDB replica set (`rs0`) for ACID message sequencing and to Redis for cross-instance Socket.IO pub/sub, presence leases, typing indicators, and sliding-counter rate limits.

```mermaid
flowchart LR
  Client["React 19 + Socket.IO Client"] -->|Same-Origin HTTP & WS| Proxy["Nginx / Vite Dev Proxy"]
  Proxy -->|/api & /socket.io| API["Express 5 + Socket.IO Server"]
  API -->|ACID Transactions & Models| Mongo[("MongoDB Replica Set rs0")]
  API -->|Presence, Rate Limit & Pub/Sub| Redis[("Redis 7")]
  Redis <-->|Cross-Instance Fan-Out| Peer["Additional Backend Instances"]
  API -->|UUID Streams & ACL| Storage["Private Upload Storage"]
  API -->|Password Reset Emails| SMTP["SMTP / Mailpit"]
```

## Screenshots / Preview

### 1. Authentication & Login Screen
![Authentication and Login Screen](screenshots/image1.webp)
The split-layout entry screen pairs a branded messaging preview panel with the sign-in form supporting email/password authentication, password recovery navigation, and account registration switching.

### 2. Main Messaging Workspace & Empty State
![Main Messaging Workspace](screenshots/image2.webp)
The primary workspace combines a compact navigation rail, a searchable conversation sidebar across joined threads, and a welcome canvas with quick-start actions to initiate chats or search message history.

### 3. Unread Conversations Filter View
![Unread Conversations Filter](screenshots/image3.webp)
Selecting the unread filter tab isolates threads containing unread messages, displaying per-conversation unread counters and mute indicators for rapid inbox triage.

### 4. Archived Conversations Filter View
![Archived Conversations Filter](screenshots/image4.webp)
The archived tab separates muted or tucked-away conversations from the active inbox while preserving full message history and per-account archive preferences.

### 5. New Private Conversation Modal
![New Private Conversation Modal](screenshots/image5.webp)
Triggered from the workspace compose button, the private messaging tab lets users search discoverable accounts or select existing friends to open or resume a direct conversation.

### 6. Create Group Conversation Modal
![Create Group Conversation Modal](screenshots/image6.webp)
The group creation tab allows users to name a new group chat, search contacts, and select multiple members before initializing a shared group workspace.

### 7. Active Group Chat View
![Active Group Chat View](screenshots/image7.webp)
An open group conversation displays the real-time connection status banner, participant header, chronological date dividers, message bubbles, and a composer with file attachment and emoji controls.

### 8. Group Conversation Details & Member Management Modal
![Group Conversation Details Modal](screenshots/image8.webp)
The conversation details drawer provides archive and mute toggles, group avatar/title/description editing for group admins, and a member roster with role promotion, demotion, and removal actions.

### 9. Message History Search Modal
![Message History Search Modal](screenshots/image9.webp)
The search dialog queries accessible message history by keyword across all joined conversations or narrows results to the currently active thread with jump-to-message navigation.

### 10. Contacts & Friends Directory
![Contacts and Friends Directory](screenshots/image10.webp)
The contacts view lists accepted connections with user search capabilities and quick buttons to open a direct chat or inspect a contact's profile card.

### 11. User Profile & Account Actions Modal
![User Profile Modal](screenshots/image11.webp)
Inspecting a user opens a modal showing their avatar, display name, username, and bio (filtered by privacy settings), alongside direct buttons to start a conversation, block the account, or file an abuse report.

### 12. Abuse Report Submission Modal
![Abuse Report Modal](screenshots/image12.webp)
The reporting form enables users to select a violation category, write an incident description, and optionally attach a specific message as an isolated evidence snapshot for moderator review.

### 13. Incoming Friend Requests Tab
![Incoming Friend Requests Tab](screenshots/image13.webp)
Pending incoming friend requests appear in a dedicated queue where recipients can immediately accept or decline connection requests.

### 14. Sent Friend Requests Tab
![Sent Friend Requests Tab](screenshots/image14.webp)
The sent requests tab tracks outgoing friend invitations and provides one-click cancellation before acceptance.

### 15. In-App Notifications Modal
![In-App Notifications Modal](screenshots/image15.webp)
The notifications overlay aggregates recent message and friend activity with timestamps, unread highlights, deep links into conversations or contacts, and a mark-all-read action.

### 16. Account Settings — Profile Tab
![Account Settings Profile Tab](screenshots/image16.webp)
Users can upload a new profile avatar, update their display name and bio, and view immutable account identifiers such as username and email.

### 17. Account Settings — Privacy & Blocklist Tab
![Account Settings Privacy Tab](screenshots/image17.webp)
Granular privacy controls configure visibility for online presence, last seen timestamps, who can initiate contact or group invites, search discoverability, and the active account blocklist.

### 18. Account Settings — Notification Preferences Tab
![Account Settings Notification Preferences Tab](screenshots/image18.webp)
Users can independently enable or disable new-message notifications and control whether message text previews are stored inside notification payloads.

### 19. Account Settings — Devices & Active Sessions Tab
![Account Settings Devices and Sessions Tab](screenshots/image19.webp)
The session manager lists active and historical device logins with User-Agent metadata, last activity timestamps, expiration dates, single-session revocation, and a bulk revoke-other-sessions control.

### 20. Trust & Safety Moderation Queue
![Trust and Safety Moderation Queue](screenshots/image20.webp)
Visible exclusively to system administrators, the moderation workspace provides status filtering (`new`, `reviewing`, `actioned`, `closed`) over incoming user reports.

### 21. Moderation Report Review & Enforcement Panel
![Moderation Report Review Panel](screenshots/image21.webp)
Selecting a report reveals only the reporter's description and the submitted message evidence snapshot—without exposing private conversation history—alongside status controls and enforcement actions (`warn`, `restrict`, `suspend`, `disable`, `restore`).

### 22. Moderation Audit Log View
![Moderation Audit Log View](screenshots/image22.webp)
The audit tab displays a chronological ledger of administrative moderation actions, including action type, reason, actor ID, target ID, and timestamp.

## Prerequisites

- **Node.js**: v22 or newer (v22 used in Docker images; ES Modules supported natively)
- **npm**: v10 or newer (workspace support required)
- **Docker & Docker Compose**: Required to run MongoDB 8.0 (`rs0` replica set), Redis 7, and Mailpit locally (or equivalent standalone MongoDB replica set + Redis + SMTP instances)

## Installation & Setup

1. Clone the repository and enter the project directory:
   ```bash
   git clone https://github.com/weztcy/ChatSphere-Real-Time-Messaging-Communication-Platform.git
   cd "ChatSphere - Real-Time Messaging & Communication Platform"
   ```
2. Install workspace dependencies for both frontend and backend:
   ```bash
   npm ci
   ```
3. Create local environment configuration files from the provided templates:
   ```bash
   cp backend/.env.example backend/.env
   cp frontend/.env.example frontend/.env
   ```
4. Start the required infrastructure services (MongoDB replica set, Redis, and Mailpit):
   ```bash
   docker compose up -d mongo redis mailpit
   ```
5. Optionally seed local development demo accounts (set `ALLOW_DEMO_SEED=1` for local use):
   ```bash
   ALLOW_DEMO_SEED=1 npm run seed
   ```

## Usage

Run the API server and Vite frontend concurrently in development mode, or start the full containerized stack via Docker Compose. Always access the web app through `http://localhost:5183` so the browser `Origin` header matches `APP_ORIGIN`.

1. Start both backend (`http://127.0.0.1:4183`) and frontend (`http://localhost:5183`) in watch mode:
   ```bash
   npm run dev
   ```
2. Open `http://localhost:5183` in your browser to register a new account or sign in, and inspect password-reset emails locally via Mailpit at `http://localhost:8183`.
3. Run the attachment orphan cleanup utility when needed (removes unreferenced upload files older than 24 hours):
   ```bash
   npm run cleanup -w backend
   ```

## Environment Variables

The backend reads runtime settings from `backend/.env` (or container environment variables in Docker Compose), while the frontend uses `frontend/.env` strictly for the Vite dev proxy target so no secrets are ever bundled into client code.

| Variable | Description | Example |
| :--- | :--- | :--- |
| `NODE_ENV` | Runtime mode (`development` or `production`) | `development` |
| `PORT` | HTTP and Socket.IO server listening port | `4183` |
| `APP_ORIGIN` | Allowed frontend origin enforced by CORS, `originGuard`, and WebSocket handshake | `http://localhost:5183` |
| `MONGODB_URI` | MongoDB replica set connection string required for ACID transactions | `mongodb://127.0.0.1:27183/chatsphere?replicaSet=rs0&directConnection=true` |
| `REDIS_URL` | Redis connection URL for pub/sub, presence, typing, and rate limits | `redis://127.0.0.1:6383` |
| `REDIS_PREFIX` | Key namespace prefix separating environments or test runs | `chatsphere` |
| `UPLOAD_DIR` | Private filesystem directory for attachments and avatars | `./uploads` |
| `SESSION_DAYS` | Session cookie and database expiration lifetime in days | `30` |
| `MAX_FILE_MB` | Maximum upload file size per attachment in megabytes | `10` |
| `DELETE_FOR_ALL_MINUTES` | Time window allowing senders to delete messages for everyone | `15` |
| `SMTP_HOST` | Outbound SMTP server hostname for password recovery emails | `127.0.0.1` |
| `SMTP_PORT` | Outbound SMTP port (Mailpit defaults to `1183` locally) | `1183` |
| `SMTP_FROM` | Sender address displayed on password reset emails | `ChatSphere <no-reply@chatsphere.local>` |
| `COOKIE_SECURE` | Enforces `Secure` flag on `cs_session` cookie (required `true` in HTTPS production) | `false` |
| `TRUST_PROXY` | Trusts single upstream reverse proxy `X-Forwarded-*` headers when `true` | `false` |
| `VITE_API_TARGET` | Upstream backend URL used by Vite dev server proxy | `http://127.0.0.1:4183` |

Example `backend/.env` configuration:

```dotenv
NODE_ENV=development
PORT=4183
APP_ORIGIN=http://localhost:5183
MONGODB_URI=mongodb://127.0.0.1:27183/chatsphere?replicaSet=rs0&directConnection=true
REDIS_URL=redis://127.0.0.1:6383
REDIS_PREFIX=chatsphere
UPLOAD_DIR=./uploads
SESSION_DAYS=30
MAX_FILE_MB=10
DELETE_FOR_ALL_MINUTES=15
SMTP_HOST=127.0.0.1
SMTP_PORT=1183
SMTP_FROM=ChatSphere <no-reply@chatsphere.local>
COOKIE_SECURE=false
TRUST_PROXY=false
```

## API Documentation

ChatSphere exposes a REST API under `/api` alongside WebSocket events over `/socket.io/`. All mutating HTTP requests require an exact `Origin` match against `APP_ORIGIN` and return `Cache-Control: no-store`. See [API.md](API.md) for full request/response schemas and WebSocket event contracts.

| Method | Endpoint | Description | Authentication |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Checks MongoDB replica set and Redis readiness | Public |
| `POST` | `/api/auth/register` | Registers a user account and sets `cs_session` cookie | Public (Rate-limited) |
| `POST` | `/api/auth/login` | Authenticates credentials and creates a device session | Public (Rate-limited) |
| `GET` | `/api/auth/me` | Returns authenticated user profile, `sessionId`, and file/delete policies | Session Cookie |
| `POST` | `/api/auth/logout` | Revokes current session and disconnects its socket | Session Cookie |
| `GET` / `DELETE` | `/api/auth/sessions` & `/:id` | Lists device sessions or revokes a specific session | Session Cookie |
| `POST` | `/api/auth/forgot-password` & `/reset-password` | Sends SMTP reset link and consumes single-use reset tokens | Public (Rate-limited) |
| `GET` / `PATCH` | `/api/users/search` & `/api/users/me` | Searches discoverable users and updates profile/privacy | Session Cookie |
| `POST` / `DELETE` | `/api/users/:id/block` | Blocks or unblocks a user account | Session Cookie |
| `GET` / `POST` / `PATCH` | `/api/friends` & `/:id` | Lists, sends, accepts, rejects, cancels, or removes friendships | Session Cookie |
| `GET` / `POST` | `/api/conversations` | Lists non-hidden conversations or creates private/group chats | Session Cookie |
| `GET` / `POST` | `/api/conversations/:id/messages` | Cursor-paginated history (`before`/`after`/`around`) & idempotent send | Conversation Member |
| `POST` | `/api/conversations/:id/receipts` | Marks up to 100 messages as `delivered` or `read` | Conversation Member |
| `DELETE` | `/api/conversations/:id/messages/:mid` | Deletes a message for self or for everyone (`<= 15m`) | Conversation Member |
| `PATCH` / `POST` | `/api/conversations/:id/group` & `/members` | Updates group metadata, adds members, or manages roles | Group Admin / Member |
| `POST` / `GET` | `/api/files` & `/api/files/:id` | Uploads magic-byte-verified files or streams authorized downloads | Session & ACL Check |
| `GET` / `POST` | `/api/notifications` & `/read` | Fetches cursor-paginated notifications or marks all read | Session Cookie |
| `POST` | `/api/reports` | Submits an abuse report with optional evidence message snapshot | Session Cookie |
| `GET` / `PATCH` / `POST` | `/api/admin/reports` & `/:id/actions` | Reviews reports, applies moderation actions, and reads audit logs | System `admin` Role |

Example idempotent message request and response:

```json
// POST /api/conversations/6740a1b2c3d4e5f600000010/messages
{
  "clientMessageId": "550e8400-e29b-41d4-a716-446655440000",
  "text": "Hello team, sharing the updated schedule.",
  "attachmentIds": []
}
```

## Database Configuration

MongoDB 8.0 runs as a single-node replica set (`rs0`) because `sendMessage` and moderation enforcement actions rely on multi-document ACID transactions (`session`) to keep conversation sequence numbers, messages, attachments, and notifications consistent. Redis 7 complements MongoDB by storing volatile presence sorted sets, 4-second typing TTL keys, Socket.IO pub/sub channels, and rate-limit counters.

1. Start MongoDB (`rs0` initialized automatically by the Compose healthcheck) and Redis:
   ```bash
   docker compose up -d mongo redis
   ```
2. Verify replica set health and backend readiness via `/api/health`:
   ```bash
   curl http://127.0.0.1:4183/api/health
   ```
3. Application schemas and unique/TTL indexes (`User`, `Session`, `Reset`, `Friendship`, `Conversation`, `Message`, `Attachment`, `Block`, `Report`, `Notification`, `AuditLog`) are initialized automatically on startup via `ensureIndexes()`.

## Authentication & Authorization

Security boundaries enforce strict session isolation, origin validation, and least-privilege access across REST and WebSocket endpoints.

- **Opaque HttpOnly Sessions**: Logins generate a 256-bit random token stored only in the `cs_session` cookie (`httpOnly: true`, `sameSite: 'lax'`, `secure` controlled by `COOKIE_SECURE`), while MongoDB stores only its SHA-256 hash (`select: false`).
- **Password & Reset Hygiene**: Passwords require uppercase, lowercase, and numeric characters (10–128 chars) hashed with `bcryptjs` cost 12; password resets issue single-use 30-minute tokens via SMTP and revoke all active sessions on completion.
- **Origin & WebSocket Handshake Guard**: Every non-`GET`/`HEAD`/`OPTIONS` HTTP route and Socket.IO handshake validates that `req.headers.origin` matches `APP_ORIGIN` exactly; WebSocket handlers re-verify session validity on every event and on a 15-second interval.
- **RBAC & Account Enforcement**: Platform roles (`user`, `admin`), account statuses (`active`, `restricted`, `suspended`, `disabled`), and group member roles (`admin`, `member`) enforce granular authorization; revoking a session or suspending an account immediately disconnects sockets in `session:<id>` or `user:<id>` across backend instances.

## Testing

The repository includes syntax checks, a 16-scenario backend integration test suite using two concurrent HTTP/Socket.IO server instances backed by isolated MongoDB test databases and Redis prefixes, and a Playwright end-to-end browser suite.

- **Syntax & Build Verification**: Validates all backend `.js` modules via `node --check` and builds the production Vite bundle.
- **Backend Integration Suite (`backend/test/integration.test.js`)**: Exercises password policies, friendship state transitions, private/group access control, cross-instance Socket.IO Redis relay, idempotency races, pagination/offline sync, magic-byte file security, moderation isolation, session revocation, and SMTP password resets.
- **Browser E2E Suite (`frontend/test/*.spec.js`)**: Covers registration, real-time messaging/retry/attachments across two browser contexts, mobile responsive layouts (`390x844`), and moderation workflows.

```bash
# Run backend syntax check and frontend production build
npm run check

# Run backend integration tests (requires MongoDB rs0, Redis, and Mailpit)
npm test

# Run Playwright browser E2E tests (requires running app + seeded demo data)
npm run test:e2e
```

## Build & Deployment

ChatSphere supports both standalone frontend bundling and full multi-container orchestration through Docker Compose, pairing an Express backend container with an Nginx static/reverse-proxy container.

1. Run syntax checks and compile the optimized frontend bundle (`frontend/dist/`):
   ```bash
   npm run check
   ```
2. Build and start the entire production-like local stack (`mongo`, `redis`, `mailpit`, `backend`, `frontend`) with health checks:
   ```bash
   docker compose up -d --build --wait
   ```
3. For internet-facing production deployments, configure `backend/.env.production.example` with HTTPS termination at the reverse proxy, `COOKIE_SECURE=true`, `APP_ORIGIN=https://your-domain`, authenticated MongoDB replica set and private Redis with TLS, persistent shared storage for `UPLOAD_DIR`, and WebSocket upgrade timeouts exceeding 45 seconds.

## Contributing

Contributions are welcome to improve reliability, accessibility, or documentation. Please follow these steps when submitting changes:

1. Fork the repository.
2. Create a feature or fix branch from `main`.
3. Implement and test your changes locally (`npm run check` and `npm test`).
4. Commit your changes with clear, descriptive messages and push the branch.
5. Open a pull request detailing the motivation and verification performed.

## License

This project is licensed under the MIT License.
See the [LICENSE](LICENSE) file for details.

## Author & Contact

**Yohanes Dimas Pratama**

- GitHub: [github.com/weztcy](https://github.com/weztcy)
- Portfolio: [yohanesdimas.com](https://yohanesdimas.com)
- LinkedIn: [linkedin.com/in/yohanes-dimas](https://www.linkedin.com/in/yohanes-dimas)

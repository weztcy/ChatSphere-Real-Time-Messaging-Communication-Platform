# Portfolio Project Data — ChatSphere - Real-Time Messaging & Communication Platform

- **Category:** `web-development` (`Web Development`)
- **Accent Color:** `cyan`
- **Target Assets Folder:** `public/images/projects/chatsphere_real_time_messaging/`
- **Required Local Images:** `banner.webp`, `image01.webp` .. `image22.webp`

## TypeScript Data (`ProjectCaseStudy`)

```typescript
{
  "id": "chatsphere-real-time-messaging-communication-platform",
  "code": "PRO-78 // WEB-21",
  "title": "ChatSphere - Real-Time Messaging & Communication Platform",
  "category": "web-development",
  "categoryLabel": "Website",
  "year": "2026",
  "status": "Completed",
  "accentColor": "cyan",
  "repoUrl": "https://github.com/weztcy/ChatSphere-Real-Time-Messaging-Communication-Platform",
  "license": "MIT License",
  "banner": "/images/projects/chatsphere_real_time_messaging/banner.webp",
  "summary": "Full-stack real-time messaging platform with ACID sequencing, Redis pub/sub sync, HttpOnly session security, and trust-and-safety moderation.",
  "projectDescription": "ChatSphere is a full-stack real-time messaging platform built with React, Express, Socket.IO, MongoDB replica set transactions, and Redis. It delivers idempotent chat ordering, cross-instance WebSocket sync, magic-byte file protection, granular privacy controls, and audited moderation.",
  "architectureSummary": "Same-origin React client via Nginx/Vite proxy to Express + Socket.IO nodes backed by MongoDB rs0 transactions and Redis pub/sub.",
  "techStack": [
    "JavaScript",
    "React",
    "Vite",
    "Node.js",
    "Express",
    "Socket.IO",
    "MongoDB",
    "Mongoose",
    "Redis",
    "Zod",
    "Multer",
    "Nodemailer",
    "Nginx",
    "Docker",
    "Playwright"
  ],
  "telemetryMatrix": {
    "projectType": "Full-Stack Messaging Platform",
    "targetPlatform": "Web Application & REST/WS API",
    "primaryDomain": "Real-Time Communication & Safety",
    "architecturePipeline": "React -> Proxy -> Express -> Mongo/Redis",
    "testingAndAudit": "Passed",
    "projectStatus": "Completed",
    "projectYear": "2026"
  },
  "projectInfo": {
    "projectType": "Full-Stack Real-Time Messaging Platform",
    "developmentStatus": "Completed",
    "developmentYear": "2026",
    "platform": "Web Browser (Desktop & Mobile Responsive)",
    "projectCategory": "Web Development"
  },
  "projectBackground": "Real-time web chat systems frequently suffer from duplicate messages on unstable networks, out-of-order timestamps, stale WebSocket room permissions after member removal, and insecure file uploads. ChatSphere was engineered as a cohesive communication workspace that solves these reliability and trust-and-safety gaps end to end.",
  "problemStatements": [
    {
      "title": "Non-Deterministic Ordering & Duplicate Retries",
      "description": "Device clocks skew across clients and network retries can duplicate messages if sequence assignment and idempotency are not enforced atomically on the server.",
      "issueCode": "ISSUE_01"
    },
    {
      "title": "Stale Conversation Room Permissions",
      "description": "Subscribing WebSocket connections directly to conversation rooms risks leaking real-time events to removed group members or revoked device sessions.",
      "issueCode": "ISSUE_02"
    },
    {
      "title": "Cross-Instance Sync & Offline Message Gaps",
      "description": "Redis pub/sub relays live events across backend instances without persisting missed history, causing silent message gaps when clients drop offline.",
      "issueCode": "ISSUE_03"
    },
    {
      "title": "Unsafe Uploads & Moderation Privacy Exposure",
      "description": "Trusting browser MIME headers risks XSS or malware delivery, while naive admin panels expose unrelated private message history during abuse review.",
      "issueCode": "ISSUE_04"
    }
  ],
  "projectObjectives": [
    {
      "title": "Atomic Message Sequencing & Idempotency",
      "description": "Execute message sends inside MongoDB replica set transactions with monotonic conversation sequence counters and unique (senderId, clientMessageId) keys.",
      "targetTag": "TARGET_01"
    },
    {
      "title": "Zero-Leak Session & Room Isolation",
      "description": "Bind sockets to user and session rooms, enforce exact APP_ORIGIN matching, store SHA-256 HttpOnly session digests, and revalidate sessions periodically and per event.",
      "targetTag": "TARGET_02"
    },
    {
      "title": "Resilient Reconnect & Presence Leases",
      "description": "Pair Socket.IO Redis pub/sub with sequence-based HTTP delta catch-up and Redis sorted-set presence leases with 15s heartbeats and 10s expiry sweeps.",
      "targetTag": "TARGET_03"
    },
    {
      "title": "Content-Verified Files & Scoped Moderation",
      "description": "Inspect file magic bytes via file-type, stream private downloads under CSP sandbox headers, and limit moderator visibility to reported evidence snapshots.",
      "targetTag": "TARGET_04"
    }
  ],
  "coreFeatures": [
    {
      "title": "Transactional Private & Group Messaging",
      "description": "Supports 1-on-1 private threads and up to 100-member groups with monotonic sequence ordering, idempotent UUID retries, delete-for-me, and 15-minute delete-for-everyone tombstones.",
      "badge": "Messaging"
    },
    {
      "title": "Viewport-Aware Delivery & Read Receipts",
      "description": "Tracks client sending/failed states, server-persisted delivery acknowledgments, and focus/visibility-verified read receipts with per-member receipt breakdowns in groups.",
      "badge": "Real-Time Sync"
    },
    {
      "title": "Redis-Backed Presence, Typing & Rate Limits",
      "description": "Maintains sorted-set socket leases with automatic expiry sweeps, 4-second typing TTL indicators, and atomic Lua-scripted sliding rate limiters across REST and WebSockets.",
      "badge": "Infrastructure"
    },
    {
      "title": "Protected Private File & Avatar Storage",
      "description": "Validates uploaded images, PDFs, Office documents, ZIP archives, and UTF-8 text/CSV files by content signature, storing them under random UUIDs outside the static web root.",
      "badge": "Security"
    },
    {
      "title": "Friendships, Privacy & Multi-Device Sessions",
      "description": "Provides friend requests, two-way blocking, per-user archive/mute/clear settings, granular visibility preferences, SMTP password recovery, and instant remote session revocation.",
      "badge": "User Control"
    },
    {
      "title": "Trust & Safety Moderation Console",
      "description": "Enables abuse reporting with isolated message evidence snapshots, administrator triage workflows, graduated account enforcement actions, and immutable 365-day audit logs.",
      "badge": "Moderation"
    }
  ],
  "interfaceShowcase": [
    {
      "imageUrl": "/images/projects/chatsphere_real_time_messaging/image01.webp"
    },
    {
      "imageUrl": "/images/projects/chatsphere_real_time_messaging/image02.webp"
    },
    {
      "imageUrl": "/images/projects/chatsphere_real_time_messaging/image03.webp"
    },
    {
      "imageUrl": "/images/projects/chatsphere_real_time_messaging/image04.webp"
    },
    {
      "imageUrl": "/images/projects/chatsphere_real_time_messaging/image05.webp"
    },
    {
      "imageUrl": "/images/projects/chatsphere_real_time_messaging/image06.webp"
    },
    {
      "imageUrl": "/images/projects/chatsphere_real_time_messaging/image07.webp"
    },
    {
      "imageUrl": "/images/projects/chatsphere_real_time_messaging/image08.webp"
    },
    {
      "imageUrl": "/images/projects/chatsphere_real_time_messaging/image09.webp"
    },
    {
      "imageUrl": "/images/projects/chatsphere_real_time_messaging/image10.webp"
    },
    {
      "imageUrl": "/images/projects/chatsphere_real_time_messaging/image11.webp"
    },
    {
      "imageUrl": "/images/projects/chatsphere_real_time_messaging/image12.webp"
    },
    {
      "imageUrl": "/images/projects/chatsphere_real_time_messaging/image13.webp"
    },
    {
      "imageUrl": "/images/projects/chatsphere_real_time_messaging/image14.webp"
    },
    {
      "imageUrl": "/images/projects/chatsphere_real_time_messaging/image15.webp"
    },
    {
      "imageUrl": "/images/projects/chatsphere_real_time_messaging/image16.webp"
    },
    {
      "imageUrl": "/images/projects/chatsphere_real_time_messaging/image17.webp"
    },
    {
      "imageUrl": "/images/projects/chatsphere_real_time_messaging/image18.webp"
    },
    {
      "imageUrl": "/images/projects/chatsphere_real_time_messaging/image19.webp"
    },
    {
      "imageUrl": "/images/projects/chatsphere_real_time_messaging/image20.webp"
    },
    {
      "imageUrl": "/images/projects/chatsphere_real_time_messaging/image21.webp"
    },
    {
      "imageUrl": "/images/projects/chatsphere_real_time_messaging/image22.webp"
    }
  ],
  "userFlow": {
    "summary": "Users authenticate via an HttpOnly session cookie, establish a same-origin WebSocket connection, manage friends or group memberships, and exchange idempotent messages and validated attachments with live presence, receipts, and privacy-scoped moderation.",
    "steps": [
      {
        "step": "01",
        "title": "Authenticate & Establish Session",
        "description": "User registers or logs in; the server hashes credentials with bcrypt, stores a SHA-256 session digest, and issues the cs_session HttpOnly cookie.",
        "actorOrNode": "Browser / Auth API"
      },
      {
        "step": "02",
        "title": "Sync Workspace & Connect Socket.IO",
        "description": "The React client loads conversations, contacts, and notifications over REST while connecting WebSocket-only Socket.IO into user and session rooms.",
        "actorOrNode": "useWorkspace / Socket.IO"
      },
      {
        "step": "03",
        "title": "Initiate Private or Group Chats",
        "description": "Users search discoverable accounts, accept friend requests, and open unique private threads or multi-member groups enforced by contact privacy rules.",
        "actorOrNode": "Contacts / Conversations API"
      },
      {
        "step": "04",
        "title": "Send Transactional Messages & Files",
        "description": "Optional attachments are content-sniffed via POST /api/files, then linked inside a MongoDB ACID transaction that increments seq and broadcasts message:new.",
        "actorOrNode": "Messaging Service / MongoDB"
      },
      {
        "step": "05",
        "title": "Acknowledge Receipts & Recover Offline",
        "description": "Recipients emit delivered and viewport-visible read receipts, while reconnecting clients fetch missed messages via sequence-based HTTP after pagination.",
        "actorOrNode": "ChatPanel / Redis Adapter"
      },
      {
        "step": "06",
        "title": "Manage Sessions & Moderate Reports",
        "description": "Users tune privacy or revoke device sessions instantly across nodes, while admins review isolated evidence snapshots and record audited enforcement actions.",
        "actorOrNode": "Settings / Moderation Console"
      }
    ]
  },
  "systemArchitecture": {
    "summary": "ChatSphere pairs a React SPA behind an Nginx or Vite same-origin proxy with stateless Express and Socket.IO backend nodes. Persistent state and ACID message transactions live in a MongoDB replica set, while Redis handles pub/sub fan-out, presence, and rate limits.",
    "layers": [
      {
        "name": "Client Presentation Layer",
        "role": "Renders responsive chat workspace, optimistic sending/retry states, contacts, settings, and admin moderation views.",
        "components": ["React Workspace", "useWorkspace Hook", "ChatPanel", "Socket.IO Client"]
      },
      {
        "name": "Edge Proxy & Transport Layer",
        "role": "Serves static assets, enforces CSP and nosniff headers, and proxies /api and WebSocket upgrades same-origin.",
        "components": ["Nginx Reverse Proxy", "Vite Dev Proxy", "Origin Guard Middleware"]
      },
      {
        "name": "Application & Real-Time Layer",
        "role": "Validates Zod payloads, enforces RBAC and privacy rules, processes multipart uploads, and coordinates real-time events.",
        "components": ["Express REST Routers", "Socket.IO Server", "Messaging & Access Services", "Pino Logger"]
      },
      {
        "name": "Persistence & Ephemeral State Layer",
        "role": "Guarantees transactional message ordering, TTL retention, private file storage, cross-node pub/sub, and presence tracking.",
        "components": ["MongoDB Replica Set rs0", "Redis Pub/Sub & Sorted Sets", "Private Filesystem Uploads", "SMTP / Mailpit"]
      }
    ]
  },
  "databaseDataFlow": {
    "type": "Database Schema / ERD",
    "summary": "Eleven Mongoose collections on a MongoDB replica set store relational identity, security, messaging, and moderation records with TTL cleanup indexes, complemented by Redis sorted sets and ephemeral keys for presence, typing, and rate limits.",
    "entitiesOrPipelines": [
      {
        "name": "User & Session & Reset",
        "type": "MongoDB Collections",
        "fields": ["email", "username", "passwordHash", "role", "status", "privacy", "tokenHash", "expiresAt", "revokedAt"]
      },
      {
        "name": "Conversation & Message",
        "type": "MongoDB Collections",
        "fields": ["type", "privateKey", "members", "seq", "clientMessageId", "text", "attachmentIds", "receipts", "deletedAt"]
      },
      {
        "name": "Attachment",
        "type": "MongoDB Collection",
        "fields": ["uploaderId", "messageId", "conversationId", "storageKey", "originalName", "mime", "size", "kind"]
      },
      {
        "name": "Friendship & Block",
        "type": "MongoDB Collections",
        "fields": ["pair", "requesterId", "recipientId", "status", "blockerId", "blockedId"]
      },
      {
        "name": "Report, Notification & AuditLog",
        "type": "MongoDB Collections",
        "fields": ["reporterId", "reportedId", "category", "evidence", "status", "type", "readAt", "actorId", "action", "metadata"]
      },
      {
        "name": "Redis Presence, Typing & Rate Limiter",
        "type": "Redis Data Structures",
        "fields": ["presence:expiry (ZSET)", "presence:<uid> (ZSET)", "typing:<cid>:<uid> (TTL 4s)", "rate:<scope> (Lua INCR/EXPIRE)"]
      }
    ]
  },
  "technicalImplementation": [
    {
      "category": "Concurrency & Ordering",
      "title": "ACID Multi-Document Send with Idempotency Lock",
      "description": "sendMessage wraps membership verification, contact policy checks, attachment ownership binding, conversation seq increment, message creation, and notification generation inside a single MongoDB replica set transaction, guarded by unique (senderId, clientMessageId) and (conversationId, seq) indexes.",
      "badge": "Transactions"
    },
    {
      "category": "Real-Time Architecture",
      "title": "User/Session Rooms & Sequence-Based Catch-Up",
      "description": "Sockets join user:<id> and session:<id> rooms rather than conversation rooms to prevent stale broadcasts after removal; reconnects trigger paginated HTTP after=<seq> fetches to reconcile messages missed during offline intervals.",
      "badge": "Socket.IO"
    },
    {
      "category": "Presence & Rate Limiting",
      "title": "Sorted-Set Lease Sweeps & Atomic Lua Limiters",
      "description": "Connected sockets renew 45-second sorted-set leases every 15 seconds while a 10-second sweep clears dead connections and updates lastSeen; HTTP and WebSocket routes enforce atomic Lua INCR/EXPIRE rate limits.",
      "badge": "Redis"
    },
    {
      "category": "File Security",
      "title": "Magic-Byte Inspection & Sandboxed Private Streaming",
      "description": "Uploads inspect binary headers with file-type (and strict UTF-8 decoding for TXT/CSV), persist files with UUID filenames outside web roots, verify participant ACLs on download, and serve headers with nosniff and sandboxed CSP.",
      "badge": "AppSec"
    },
    {
      "category": "Trust & Safety",
      "title": "Evidence-Scoped Moderation & Session Termination",
      "description": "Reports capture an isolated snapshot of a flagged message so moderators never browse private chat logs; suspend or disable actions atomically revoke all user sessions and disconnect live sockets across backend nodes.",
      "badge": "Moderation"
    }
  ],
  "primaryTechSpecs": {
    "programmingLanguage": "JavaScript",
    "framework": "React & Express",
    "database": "MongoDB & Redis"
  },
  "architectureQuality": {
    "badges": [
      "ACID Message Transactions",
      "Redis PubSub Sync",
      "HttpOnly Session Guard",
      "Magic Byte Validation"
    ]
  }
}
```

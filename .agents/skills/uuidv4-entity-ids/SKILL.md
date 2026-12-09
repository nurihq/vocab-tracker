---
name: uuidv4-entity-ids
description: Mandatory standard requiring full 36-character RFC 4122 UUIDv4 identifiers for all new database tables, DynamoDB entities, API resources, URLs, and client/server ID generators. Always reference this skill whenever creating a new table, adding a new entity/record type, or writing ID generation logic.
---

# UUIDv4 Entity & Table ID Standard

All newly created database tables, entities, records, and URL-exposed resource identifiers MUST use full 36-character RFC 4122 **UUIDv4** strings (e.g. `550e8400-e29b-41d4-a716-446655440000`).

## 1. Rules

1. **Always generate full UUIDv4 IDs** for any new table, DynamoDB item, SQL row, API resource, or client-created entity (`deckId`, `wordId`, `orderId`, `sessionId`, `profileId`, etc.).
2. **Never use custom timestamp/random/prefixed IDs**:
   - Do **NOT** use `'deck_' + Date.now().toString(36)`, `'w_' + ...`, `'h_' + ...`, or `Math.random().toString(36)`.
   - Do **NOT** truncate UUIDs (never `.substring(0, 8)` or `.substring(0, 10)`).
   - Do **NOT** use auto-incrementing integers for user-facing or URL-exposed IDs.
3. **Allowed exceptions**:
   - Fixed, static system enum/slug IDs that are not user-generated (e.g. built-in default decks like `all`, `inbox`, `verbs`, or ISO language codes like `km`, `ja`).
   - Existing legacy IDs already persisted in production databases must continue to be read/updated/deleted cleanly without breaking backwards compatibility.

## 2. Standard Implementations

### Node.js / TypeScript (Backend / AWS Lambda)
```ts
import { randomUUID } from 'crypto';

const id = randomUUID(); // Full 36-char RFC 4122 UUIDv4
```

### Browser JavaScript (Frontend / Offline-First)
```js
export function generateUuidV4() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}
```

### Python
```python
import uuid

record_id = str(uuid.uuid4())
```

## 3. Offline-First & Sync Pattern

When creating records optimistically on the client before cloud sync:
- Generate the full **UUIDv4** on the client and pass it to the backend create endpoint so the local record and database record share the **exact same ID** (no ID swap race conditions).
- Track unsynced local-only state via explicit boolean flags (e.g. `_isLocalOnly: true`, `_needsSync: true`) rather than encoding sync state into ID prefixes like `w_`.
- Backend create handlers should accept a client-provided ID (or fall back to `randomUUID()` when omitted).

## 4. Checklist When Adding a New Table or Entity

- [ ] DynamoDB table / SQL schema stores string UUIDv4 primary/sort entity IDs (e.g. `SK: ENTITY#<uuidv4>` or `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`).
- [ ] Backend create handler defaults to full `randomUUID()` (no truncation).
- [ ] Frontend optimistic creation uses `generateUuidV4()` and passes the ID to the API.
- [ ] URL routes accept standard hyphenated UUIDv4 segments (`[^/]+`).
- [ ] Tests verify newly created IDs match `/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i`.

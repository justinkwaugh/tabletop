# Host-Side Redo and Conditional Replay

This document specifies how to move Redo and Conditional Replay state from client memory (`GameSession.undoneActionsByGameId` / `replayQueueByGameId`) to the host backend so that:

- A passed **Undo Vote** rolling back across multiple players' turns (e.g., Player A -> Player B -> Player C) populates **every affected player's** Replay queue, even if they were offline or on another device when the vote resolved.
- Single-player Undo / Redo / Conditional Replay survives page reloads, tab switches, and device changes.
- Hot-path gameplay (`applyAction`, `GET /get/:gameId`, `checkSync`) incurs **zero extra Firestore reads/writes and zero extra Redis calls** when no replay queue is active.

Local-only games (`GameStorage.Local`), hotseat games, and Explorations continue to use the existing in-memory client queues with no network calls.

---

## 1. Agreed Product Rules

1. **Ordinary single-player Undo vs. Undo Vote initial mode:**
    - **Ordinary `undoAction`:** Starts the acting player in `mode: 'redo'` (strict linear single-step Redo; promotes to `mode: 'replay'` if they diverge with >1 undone action or merge into an existing replay tail — identical to today's UX).
    - **`resolveUndoVote` (multi-player rollback):** Starts **every** rolled-back player (including the first player at the undo point) directly in `mode: 'replay'`, so they immediately see all their undone moves in the Replay popover and can batch-replay a prefix or skip/change individual steps.
2. **Queue expiration:** A player's Replay queue remains available until they replay all steps, click `Clear` / dismiss all steps, the game finishes, a seat handover replaces the seat's user, or a later undo replaces/merges it. It is **not** auto-cleared when another player acts or when the player takes a diverging manual turn (critical for multi-company / multi-round 18xx play).
3. **Hidden-information (`protectedInformation`) games:** Supported from day 1 using strict per-player projection and `userTopic` delivery. Linear `redo` still clears on `revealsInfo`. Undo-Vote `replay` only captures a player's own non-redacted `User` actions (never instructed actions, never another player's actions). Steps that become illegal under new hidden state naturally simulate as `blocked` on the client.

---

## 2. Host vs. Client Responsibility Split

Respecting [ADR 0004 (Game UI Host Bridge Contract)](adr/0004-game-ui-host-bridge-contract.md) and [ADR 0013 (Actions carry the runs a client solved)](adr/0013-actions-carry-client-solved-runs.md):

| Responsibility                                                                             | Owner      | Rationale                                                                                |
| ------------------------------------------------------------------------------------------ | ---------- | ---------------------------------------------------------------------------------------- |
| Capturing undone `User` actions per player on `reverseActions`                             | **Host**   | Only the host observes Undo Votes for other/offline players and persists across reloads. |
| Persisting, invalidating, merging, dismissing, and clearing queues                         | **Host**   | Single authoritative source of truth across tabs/devices.                                |
| Per-player visibility/redaction filtering and `userTopic` fanout                           | **Host**   | Prevents any hidden-info leakage between players or spectators.                          |
| Local simulation (`planReplay`: `runnable` / `resolving` / `blocked` / `pending`)          | **Client** | Keeps backend CPU minimal; avoids running game engines on reads/mutations.               |
| Title-specific bridges (`FinishTrack` / `FinishStations`) & WASM autorouting (`RunTrains`) | **Client** | Mandatory per ADR 0013 (WASM autorouter only runs in clients).                           |
| Action row descriptions (`describeActionRow`) & popover UI                                 | **Client** | Title-specific UI stays in the Game UI artifact (`18xx-ui`, etc.).                       |
| `GameStorage.Local`, hotseat, and Exploration queues                                       | **Client** | No host persistence exists for local/exploration play.                                   |

**Zero game-logic runtime changes:** Replay metadata never enters `GameAction` or `GameState` schemas, so no title needs a Logic Artifact major bump.

---

## 3. Data Model (`libs/common`)

Promote the shared replay types and pure transition logic into `@tabletop/common` (e.g., `libs/common/src/game/model/playerReplay.ts`).

### Stored & Wire Shape

```ts
export const MAX_REPLAY_ENTRIES = 50

export type PlayerReplayEntry = {
    /** Patch-stripped original User action (`withoutActionPatches`), keeping id + metadata for UI descriptions. */
    recorded: GameAction
    /** Canonical `GameState.machineState` immediately before this action executed. */
    machineState?: string
}

export type PlayerReplayState = {
    playerId: string
    mode: 'redo' | 'replay'
    /** Chronological order from the undo point forward, capped at MAX_REPLAY_ENTRIES. */
    remaining: PlayerReplayEntry[]
    /**
     * Post-undo `GameState.actionCount` at which this queue was anchored.
     * Replaces client-side `anchorRunIds`/`recordedRunIds` sets so backend checks stay O(1)
     * without ever loading full action history.
     */
    anchorActionIndex: number
    /** Monotonic per-player revision for ETag mixing and HTTP-vs-realtime ordering. */
    revision: number
    updatedAt: Date
}
```

**Why store only `recorded` (not both `recorded` and `action`)?**
In `libs/frontend-components/src/lib/model/gameRedo.ts`, `resubmittable(recorded)` is a pure deterministic projection of `recorded` (`unprocessed(recorded)` minus `updatedAt` and `supersedesActionId`). Storing only `recorded` cuts Firestore document size, Redis memory, and JSON payload size by **~50%**; the client derives the resubmittable `action` in memory when hydrating `UndoneAction`.

### Internal Presence Hint on `StoredGame`

Add a small, **internal-only** field to `StoredGame` (`libs/backend-services/src/persistence/model/storedGame.ts`):

```ts
replayHolders?: Record<string, 'redo' | 'replay'>
```

- Maps only `playerId`s that **may** currently have a non-empty replay document to their mode.
- **Never exposed on the wire:** stripped when normalizing `Game` for API/notification responses (`Value.Clean(GameWithoutState, ...)` already strips `StoredGame`-only fields, and `normalizeGame` / `createGameRepresentation` must omit `replayHolders` so clients never learn whether another player has a replay queue).
- **Conservative hint semantics:**
    - Set/updated atomically inside `undoActionsFromGame` and `addActionsToGame`.
    - **Not** modified by `dismiss` or `clear` (see Section 5 — this avoids lock contention and shared-cache invalidation on `games/{gameId}`).
    - Pruned lazily on the next `addActionsToGame` / `undoActionsFromGame` if a player's replay doc is already absent.

---

## 4. State Transition Rules (O(1) Anchor Model)

### A. Capture & Merge on `reverseActions` (`undoAction`, `resolveUndoVote`, `supersedeDeclaration`)

`GameService.reverseActions` already steps backward through `actions.toReversed()` calling `gameEngine.undoProcessedAction({ action, state: gameState })`. During this single pass:

1. Record the pre-action `machineState` for each undone `ActionSource.User` action not in `reappliedIds` (reapplied standing declarations / simultaneous-group actions) and not `isInstructedAction(action)`.
2. Group qualifying actions chronologically **by `action.playerId`**.
3. **Hidden-information filter (only when `visibility !== undefined`):** For each qualifying `User` action, project that single action once from `{ kind: 'player', playerId: action.playerId }` using the `before`/`after` canonical states already in hand during the reverse pass. Drop any action that projects to `RedactedActionType` (or for single-player `redo`, match today's rule of returning empty if any own action in the window was redacted/instructed).
4. **Declaration replacement (`supersedeDeclaration`, ADR 0008):**
    - `supersedeDeclaration` calls `reverseActions` internally to rewind to an earlier out-of-turn declaration and reapply subsequent actions before applying the replacement.
    - Pass a flag (e.g., `reason: 'undo' | 'undoVote' | 'supersede'`) into `reverseActions`.
    - For `'supersede'`, do **not** capture the superseded declaration as a replayable entry; simply shift any existing player's `anchorActionIndex` by the reapplied index delta if `actionToUndo.index < existing.anchorActionIndex` (so replacing an earlier declaration does not corrupt standing replay queues).
5. **Merge per player (for `'undo'` and `'undoVote'`):**
   Let `postUndoIndex = updatedState.actionCount`, `newlyUndone = capturedByPlayer.get(playerId) ?? []`.
    - **Player has `newlyUndone.length > 0`:**
        - If `existing` exists:
            - If `postUndoIndex >= existing.anchorActionIndex`: undo stayed within the diverged branch. Stitch tail via `unreachedReplayTail(existing, newlyUndone)` (same `machineState` matching as `gameRedo.ts`), preserving later unreached steps:
              `merged = [...newlyUndone, ...tail].slice(0, MAX_REPLAY_ENTRIES)`.
            - If `postUndoIndex < existing.anchorActionIndex`: undo rolled back earlier than the prior anchor. Prepend newly undone actions:
              `merged = [...newlyUndone, ...existing.remaining].slice(0, MAX_REPLAY_ENTRIES)`.
        - Else: `merged = newlyUndone.slice(0, MAX_REPLAY_ENTRIES)`.
        - Mode:
            - `reason === 'undoVote'` -> `'replay'`.
            - `reason === 'undo'` -> `'redo'` if no prior `'replay'` tail was stitched in and `existing?.mode !== 'replay'` (or if the undo returned strictly to the prior anchor without diverging); `'replay'` if merging into a diverged replay tail.
        - `anchorActionIndex = Math.min(postUndoIndex, existing?.anchorActionIndex ?? postUndoIndex)` (for `'undo'` starting fresh, `postUndoIndex`).
    - **Player has `newlyUndone.length === 0`, but has an `existing` doc:**
        - If `existing.mode === 'redo'` -> delete (another player's undo or a rollback invalidates linear Redo).
        - If `existing.mode === 'replay'` and `postUndoIndex < existing.anchorActionIndex` -> delete (history was rolled back past this player's anchor without containing any of their actions).
        - If `existing.mode === 'replay'` and `postUndoIndex >= existing.anchorActionIndex` -> keep untouched!

### B. Advance on `applyActionToGame`

Add an optional, non-canonical request field to `actionRequestSchema` (`libs/common`):

```ts
export type ActionReplayContext =
    | { kind: 'redo'; undoneActionId: string }
    | { kind: 'replayStep'; undoneActionId: string }
    | { kind: 'replayBridge' }
```

Inside `addActionsToGame`:

1. **Fast exit (99%+ of turns):** If `!existingGame.replayHolders || Object.keys(existingGame.replayHolders).length === 0`, do **nothing** (0 reads, 0 writes).
2. **Game ended (`newState.result !== undefined`):** Delete `replay/{pid}` for every `pid` in `existingGame.replayHolders` (0 reads, blind deletes) and delete `replayHolders` on `games/{gameId}`.
3. **Other players in `replayHolders` (`pid !== actingPlayerId`):**
    - If `replayHolders[pid] === 'redo'`: blind-delete `replay/{pid}` and remove `pid` from `replayHolders` (0 reads — another player acting always ends linear Redo).
    - If `replayHolders[pid] === 'replay'`: **do nothing** (0 reads, 0 writes — multi-player Replay survives other players' actions).
4. **Acting player (`actingPlayerId in existingGame.replayHolders`):**
    - Point-read `replay/{actingPlayerId}`. If doc is absent (was cleared earlier), simply remove `actingPlayerId` from `replayHolders`.
    - Let `revealed = storedActions.some((a) => a.revealsInfo)` and `instructed = storedActions.some((a) => isInstructedAction(a))`.
    - **If `doc.mode === 'redo'`:**
        - If `replayContext?.kind === 'redo'` and `doc.remaining[0]?.recorded.id === replayContext.undoneActionId` and `!revealed` and `!instructed`:
            - Consume head (`remaining.slice(1)`), advance `anchorActionIndex = newState.actionCount`. Delete doc if empty; else write updated doc with `revision + 1`.
        - Else if `revealed || instructed`:
            - Delete doc (reveal/instructed action ends Redo).
        - Else (diverging manual action):
            - If `doc.remaining.length > 1`: promote to `mode: 'replay'` (keeping `remaining` and `anchorActionIndex`), increment `revision`, update `replayHolders[actingPlayerId] = 'replay'`.
            - Else (`remaining.length === 1`): delete doc and remove from `replayHolders`.
    - **If `doc.mode === 'replay'`:**
        - If `replayContext?.kind === 'replayBridge'`: keep `remaining` unchanged (no write needed unless bumping metadata — can skip write completely!).
        - If `replayContext?.kind === 'replayStep'`: find `idx = doc.remaining.findIndex(e => e.recorded.id === replayContext.undoneActionId)`. If found, set `remaining = doc.remaining.slice(idx + 1)`. Delete doc if empty; else write updated doc with `revision + 1`.
        - If manual action (no `replayContext`): keep `remaining` unchanged (**0 writes**!).

### C. Direct Mutations (`dismiss` / `clear`)

- **`dismiss(gameId, playerId, actionId, trimBeforeIndex?, expectedRevision?)`:**
    - Single-document Firestore transaction on `games/{gameId}/replay/{playerId}` ONLY.
    - If doc is absent, or `expectedRevision !== undefined && doc.revision !== expectedRevision`: return current doc (safe no-op against concurrent undo/action races).
    - Compute `start = trimBeforeIndex ?? 0`; `remaining = doc.remaining.slice(start).filter(e => e.recorded.id !== actionId)`.
    - If `remaining.length === 0`, delete `replay/{playerId}`; else write updated doc with `revision + 1`.
- **`clear(gameId, playerId)`:**
    - Delete `games/{gameId}/replay/{playerId}` (inside `lockWhileWriting` on `GameCacheKeys.playerReplay(gameId, playerId)`).

---

## 5. Review: Transactionality, Database Operations & Backend Processing

This section documents the engineering safeguards added specifically to protect transactional correctness, Firestore/Redis budgets, and backend CPU.

### A. Transactionality & Cache Coherence

1. **No subcollection range queries inside hot transactions:**
    - Firestore locks query ranges in transactions. We **never** query `collection('replay')` inside `addActionsToGame` or `undoActionsFromGame`.
    - All transaction reads are explicit **point reads** (`transaction.get` / `transaction.getAll`) derived from `existingGame.replayHolders` and the undone players set.
    - All reads execute before any writes (preserving Firestore's read-before-write transaction invariant).
2. **Zero contention between `dismiss`/`clear` and gameplay:**
    - Because `replayHolders` is a conservative presence hint on `StoredGame`, `dismiss` and `clear` **only transact on `games/{gameId}/replay/{playerId}`** and **never write to `games/{gameId}`**.
    - A player dismissing/clearing their popover cannot abort another player's `applyAction` transaction and never invalidates `GameCacheKeys.game(gameId)` or `GameCacheKeys.revision(gameId)` for the rest of the table.
    - If the _same_ player races `dismiss` against their own `applyAction` or an `undo`, Firestore serializes both transactions on the shared `games/{gameId}/replay/{playerId}` document, and `expectedRevision` prevents stale overwrites.
3. **Redis cache coherence (`CacheWriteLocks` + `readConsistently`):**
    - Add `GameCacheKeys.playerReplay(gameId, playerId)` (expiring TTL = `STATE_CACHE_SECONDS`, matching `volatile-lru` policy). Cache both present docs and a lightweight `{ empty: true }` sentinel so repeated reads after `clear` (before `replayHolders` is lazily pruned) hit Redis with 0 Firestore reads.
    - In `addActionsToGame` and `undoActionsFromGame`, add all mutated `playerReplay(gameId, pid)` keys to `locks.addKeys(...)` inside `this.writeGame(...)` before committing.
    - In `dismiss` and `clear`, wrap the single-doc transaction in `this.cacheService.lockWhileWriting([GameCacheKeys.playerReplay(gameId, playerId)], ...)`.
    - In `getGameForUser` (`readGameData`), when `game.replayHolders?.[playerId]` is truthy, include `GameCacheKeys.playerReplay(gameId, playerId)` in `readConsistently` (and read `replay/{playerId}` inside the fallback read-only transaction) so a load never pairs a stale `Game` with a newer `PlayerReplayState`.
4. **Out-of-order HTTP vs. realtime delivery:**
    - Every mutation returns `replayState` (with monotonic `revision`) synchronously AND emits `UpdateReplay` to `userTopic(userId)` for other open tabs. Clients ignore any incoming `replayState` whose `revision <= localRevision` (or use `null` + `revision` when cleared).
5. **Lifecycle cleanup:**
    - [`gameDeletion.ts`](../libs/backend-services/src/games/gameDeletion.ts): delete `games/{gameId}/replay/*` alongside `actionChunks` / `state` / `chats`.
    - [`seatHandover.ts`](../libs/backend-services/src/games/seatHandover.ts): delete `games/{gameId}/replay/{playerId}` and remove `playerId` from `replayHolders` inside the handover transaction so a substitute player never sees the prior player's undone moves.
    - [`gameFork.ts`](../libs/backend-services/src/games/gameFork.ts): never copy `replayHolders` or `replay/*` into forked games.

### B. Database & Cache Operations Budget

| Operation                                | Common Case (`replayHolders` empty — ~99% of traffic)                            | Active Replay Case                                                                                                                                                                                                                                                                                                                    |
| ---------------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `applyAction` (normal move)              | **+0 Firestore reads, +0 writes, +0 Redis ops**                                  | **+0 reads** if acting player not in `replayHolders`; **+1 point read** if acting player is in `replayHolders`; **+0 writes** for manual/bridge moves in `'replay'` mode; **+1 write/delete** when consuming/promoting; blind delete (0 reads) for any other player in `'redo'` mode; **+0 ops** for other players in `'replay'` mode |
| `applyAction` (game ends)                | **+0 reads, +0 writes**                                                          | **+0 reads**, `+k` blind deletes (`k = Object.keys(replayHolders).length`)                                                                                                                                                                                                                                                            |
| `GET /get/:gameId` (304 ETag hit)        | **+0 Firestore reads, +0 Redis ops**                                             | **+0 Firestore reads**, **+1 Redis GET** (`playerReplay` for viewer only)                                                                                                                                                                                                                                                             |
| `GET /get/:gameId` (200 load)            | **+0 Firestore reads, +0 Redis ops**                                             | **+0 Firestore reads** on Redis hit (+1 point read on cold cache), **+1 Redis GET**                                                                                                                                                                                                                                                   |
| `checkSync` (`InSync`)                   | **+0 Firestore reads, +0 Redis ops**                                             | **+0 Firestore reads, +0 Redis ops** (realtime `UpdateReplay` keeps active tabs synced; `replayState` only loaded on actual resync/reload)                                                                                                                                                                                            |
| `undoAction` (single-player)             | **+0 reads** (or +1 point read if chaining), **+1 write** (`replay/{playerId}`)  | Same                                                                                                                                                                                                                                                                                                                                  |
| `resolveUndoVote` (`k` affected players) | **+0 to `k` point reads** (single batched `transaction.getAll`), **`+k` writes** | Same (rare cold path)                                                                                                                                                                                                                                                                                                                 |
| `dismiss` / `clear`                      | N/A                                                                              | **1 point read + 1 write/delete** on `replay/{playerId}` only (0 writes to `games/{gameId}`)                                                                                                                                                                                                                                          |

### C. Backend Processing Safeguards

1. **Zero full-history loading or `runs(history)` scanning:**
    - Using `anchorActionIndex: number` instead of `anchorRunIds: Set<string>` eliminates any need to load all action chunks in `applyActionToGame` or `reverseActions`. All anchor checks are O(1) integer comparisons.
2. **Zero `GameEngine` replay simulation on backend:**
    - Backend never executes or validates queued replay entries. Simulation, bridging, and autorouting run exclusively on the client.
    - Added CPU per `applyAction` with an active queue: < 0.1 ms (array index lookup + integer comparisons).
3. **Single-pass visibility filtering on undo:**
    - Open-information games (`visibility === undefined`, including all 18xx titles): **0 visibility calls**.
    - Hidden-information games: project each undone `User` action **once** against its own `playerId` during `reverseActions`'s existing backward loop using the canonical `before`/`after` states already computed there (never `N players x M total actions` full history projections).
4. **Bounded storage & halved serialization cost:**
    - Hard cap `MAX_REPLAY_ENTRIES = 50` per player (keeping the earliest 50 undone moves forward from the undo point).
    - Store only patch-stripped `recorded` + `machineState` (not duplicate `action` + `recorded`), cutting Firestore doc size, Redis memory, and JSON serialization in half.
    - Strip heavy transient client-only fields (`undoPatch`, `instructedRuns`) from captured entries; the client recomputes `instructedRuns` on replay submission per ADR 0013.
5. **Minimal realtime fanout:**
    - Only publish `UpdateReplay` to `userTopic(player.userId)` when that player's `PlayerReplayState` actually changed (never on `gameTopic`, never when empty).

---

## 6. Wire & API Contracts (Additive per ADR 0004)

### HTTP Endpoints

1. **`POST /game/:titleId/action/:actionType`** (`apps/backend/src/app/routes/titleSpecific/action.ts`):
    - Request body (`actionRequestSchema`): optional `replayContext?: ActionReplayContext`.
    - Response (`ActionResultsRepresentation`): optional `replayState?: PlayerReplayState | null` (`undefined` = unchanged, `null` = cleared, object = updated).
2. **`POST /game/:titleId/undo`** (`apps/backend/src/app/routes/titleSpecific/undo.ts`):
    - Response (`UndoResultsRepresentation`): optional `replayState?: PlayerReplayState | null` (for caller's seat).
3. **`GET /api/v1/game/get/:gameId`** (`apps/backend/src/app/routes/api/game/get.ts`):
    - Response (`GameRepresentation`): optional `replayState?: PlayerReplayState` (only for seated user's own `playerId`; omitted for spectators, hotseat, Host View, or when empty).
    - ETag (`createGameRepresentationEtag`): when `game.replayHolders?.[playerId]` is truthy, mix `replayRevision` (from Redis `playerReplay`) into the per-user ETag hash. When absent, ETag computation is untouched.
4. **New title-agnostic replay routes** (`apps/backend/src/app/routes/api/game/replay.ts`):
    - `POST /api/v1/game/:gameId/replay/dismiss`
        - Body: `{ actionId: string, trimBeforeIndex?: number, expectedRevision?: number }`
        - Auth: verified active user seated in `gameId` (403/404 otherwise).
        - Response: `{ status: 'ok', payload: { replayState: PlayerReplayState | null, revision: number } }`
    - `POST /api/v1/game/:gameId/replay/clear`
        - Auth: verified active user seated in `gameId`.
        - Response: `{ status: 'ok', payload: { replayState: null, revision: number } }`

### Realtime Notifications (`libs/common/src/site/notifications/gameNotification.ts`)

- Add `GameNotificationAction.UpdateReplay = 'updateReplay'`:
    ```ts
    GameNotificationUpdateReplayData = Type.Object({
        gameId: Type.String(),
        replayState: Type.Union([PlayerReplayState, Type.Null()]),
        revision: Type.Integer({ minimum: 0 })
    })
    ```
- Published **only** to `userTopic(player.userId)` (never `gameTopic`).
- Older clients ignore unknown `GameNotificationAction` values safely.

---

## 7. Frontend Integration

1. **`TabletopApi` & `RemoteApiService`** (`libs/frontend-components/src/lib/network/tabletopApi.svelte.ts`):
    - Plumb optional `replayState` through `GameLoadResult`, `ApplyActionResponse`, and `UndoActionResponse`.
    - Accept optional `replayContext` in `applyAction(game, action, options?)`.
    - Add optional methods `dismissReplayAction?(gameId, actionId, options?)` and `clearReplay?(gameId)` so `GameSession` can capability-detect host support (ADR 0004).
2. **Site Frontend (`apps/frontend`)**:
    - `GameService.loadGame` returns `replayState` alongside `{ game, actions, historyComplete }` and passes it into `GameSession` constructor (optional field).
3. **`GameSession`** (`libs/frontend-components/src/lib/model/gameSession.svelte.ts`):
    - **Mode selection:**
        - `usesHostReplay = this.submitsToHost(context) && !context.game.hotseat && this.api.dismissReplayAction !== undefined && !this.actsThroughHostView(context)`.
        - Local, hotseat, Exploration, or older-host sessions continue using the existing local `undoneActionsByGameId` / `replayQueueByGameId` code path unchanged.
    - **Hydration & sync:**
        - Convert host `PlayerReplayState` into the existing `UndoneAction` shape (`action = resubmittable(entry.recorded)`) so `planReplay`, `ReplayPopover`, and `18xx-ui`'s `ReplayModule` work without structural changes.
        - Track `hostReplayRevision` per game; ignore incoming HTTP or `UpdateReplay` updates with `revision <= hostReplayRevision`.
        - Apply optimistic updates locally on `redo`, `replayThrough`, `dismissReplayAction`, and `clearReplay`; roll back on network failure.
        - Pass `replayContext` (`redo`, `replayBridge`, `replayStep`) on `this.api.applyAction(...)`.
    - **`GameNotifications`** (`libs/frontend-components/src/lib/model/gameNotifications.ts`):
        - Route `GameNotificationAction.UpdateReplay` directly to `GameSession.applyHostReplayUpdate(...)` (bypassing `GameReconciliation` action queue, since replay updates are independent of action-history replay and guarded by `revision`).
4. **Title UI (`libs/18xx-ui`)**:
    - No structural UI changes needed: `TurnActions`, `ReplayPopover`, and `ReplayModule` already consume `gameSession.redoableAction` / `gameSession.replayPlan`. When an Undo Vote rolls back A -> B -> C, `TurnActions` renders `Replay` automatically for B and C as soon as each becomes active.

---

## 8. Phased Implementation & Rollout Plan

### Phase 1 — Shared Model & Pure State Machine (`libs/common`)

- Add `libs/common/src/game/model/playerReplay.ts` with `PlayerReplayEntry`, `PlayerReplayState`, `ActionReplayContext`, `MAX_REPLAY_ENTRIES`, and pure transition helpers (`mergeReplayOnUndo`, `advanceReplayOnAction`, `dismissReplayEntry`).
- Add optional `replayContext` to `actionRequestSchema` and `GameNotificationAction.UpdateReplay` to `gameNotification.ts`.
- Unit tests: single-player undo/redo/diverge, multi-player Undo Vote (A -> B -> C), repeated/nested undos (both within diverged branch and earlier than anchor), ADR 0008 declaration replacement, `MAX_REPLAY_ENTRIES` capping, and reveal/instructed invalidation.

### Phase 2 — Backend Persistence, Service, Routes & Notifications (`libs/backend-services`, `apps/backend`)

- Update `StoredGame` with internal `replayHolders` (stripped from wire responses) and add `GameCacheKeys.playerReplay`.
- Implement `games/{gameId}/replay/{playerId}` reads/writes inside `FirestoreGameStore.undoActionsFromGame`, `addActionsToGame`, `dismissPlayerReplay`, `clearPlayerReplay`, `findPlayerReplay`, `deleteGame`, and `seatHandover`.
- Wire `GameService.reverseActions` (single-pass capture + per-action visibility filter), `applyActionToGame`, `getGameForUser` + `getGameEtagForUser`, and `publishReplayUpdates` (`userTopic` only).
- Add `apps/backend/src/app/routes/api/game/replay.ts` (`/dismiss`, `/clear`).
- Tests:
    - Backend integration tests for single-player undo/redo/diverge and 3-player Undo Vote + sequential replays.
    - Hidden-information tests verifying Player B never receives Player A's replay state or redacted actions, and spectators/Host View receive none.
    - Cache-coherence & ETag tests verifying 0 extra Firestore reads when `replayHolders` is empty, ETag invalidation on `dismiss`/`clear`, and no `games/{gameId}` write on `dismiss`/`clear`.

### Phase 3 — Frontend Plumbing (`libs/frontend-components`, `apps/frontend`)

- Wire `replayState`, `replayContext`, `dismissReplayAction`, `clearReplay`, and `UpdateReplay` notification handling across `TabletopApi`, `GameService`, `GameNotifications`, and `GameSession`.
- Client unit tests (optimistic rollback, revision ordering, mixed-version fallback to local queues).
- End-to-end multi-account verification against the local hosted stack (`local-hosted-game`): 3 accounts play turns -> open & pass Undo Vote -> Player A diverges -> Player B reloads browser -> Player B replays undone turns including autorouted `RunTrains`.

### Phase 4 — Deployment Order (ADR 0004)

1. **Backend** (purely additive fields, routes, and notifications; older frontends & UI artifacts unaffected).
2. **Site Frontend** (passes `replayState` and exposes `dismissReplayAction` / `clearReplay` on `TabletopApi`).
3. **Game UI artifacts** (UI-only publication for titles adopting Replay, starting with 18xx; zero Logic Artifact bumps).

### Phase 5 (Optional Follow-Up) — Undo Popover -> Undo Vote Shortcut

- Allow the Undo popover (when a player's own undo reach ends before an earlier move) to offer a "Request Undo Vote…" action reusing the existing `/vote/undo/preview` + `/vote/undo/open` flow from `PlayerVoteStrip.svelte`.

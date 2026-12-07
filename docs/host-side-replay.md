# Host-Side Redo and Conditional Replay

This document specifies how to move Redo and Conditional Replay state from client memory (`GameSession.undoneActionsByGameId` / `replayQueueByGameId`) to the host backend so that:

- A passed **Undo Vote** (or multi-player Admin Undo) rolling back across multiple players' turns (e.g., Player A -> Player B -> Player C) populates **every affected player's** Replay queue, even if they were offline or on another device when the undo resolved.
- Single-player Undo / Redo / Conditional Replay survives page reloads, tab switches, and device changes.
- Hot-path gameplay (`applyAction`, `GET /get/:gameId`, `checkSync`) incurs **zero extra Firestore reads/writes and zero extra Redis calls** when no replay queue is active, and abandoned queues self-expire without extra reads.

Local-only games (`GameStorage.Local`), hotseat games (`game.hotseat === true`), and Explorations continue to use the existing in-memory client queues with no host capture or network calls.

---

## 1. Agreed Product Rules

1. **Initial mode by undo kind:**
    - **Ordinary single-player `undoAction`:** Populates the acting player's `redo` list (strict linear single-step Redo; promotes/merges into `replay` only on divergence, matching today's client UX).
    - **`resolveUndoVote` or multi-player Admin Undo (`affectedPlayers.size > 1`):** Populates **every** rolled-back player's `replay` list directly (including the first player at the undo point), so everyone immediately sees all their undone moves in the Replay popover and can batch-replay a prefix or skip/change individual steps.
2. **Queue lifecycle & expiration:**
    - A player's `replay` list survives other players' actions and the player's own diverging manual moves (essential for multi-company / multi-round 18xx play).
    - To prevent abandoned queues from keeping `replayHolders` warm forever (especially in titles without a Replay UI or older UI artifacts), every holder entry carries a **read-free expiry horizon**:
        - `expiresAfterActionCount`: e.g. `postUndoIndex + 200` actions (or `max(150, 2 * undoneCount)`).
        - `expiresAt`: wall-clock TTL, e.g. 30 days from last capture/activity.
    - Once either horizon passes, `addActionsToGame` / `getGameForUser` treats the entry as expired with **0 Firestore reads** (blind-deleting the doc on the next game write).
    - **Title gating:** Only capture/promote host replay for titles whose published UI declares a `replay` client capability (`UiDefinition.info.clientCapabilities`, reusing the pattern from `calledGames`), so titles without a Replay UI never pay storage or transaction overhead.
    - **Hotseat exclusion:** Never capture or read host replay state when `game.hotseat` is `true`.
3. **Invalidation on reveals, instructed actions, and called/ended games:**
    - **Game end (including `callGame`):** Clears both `redo` and `replay` for all players.
    - **Linear `redo`:** Cleared on any `revealsInfo` action, `isInstructedAction`, or another player's non-exempt action (exempting standing declarations and same-simultaneous-group actions per `libs/common/src/game/engine/playerUndo.ts`).
    - **Conditional `replay`:**
        - Cleared on game end / `callGame`, expiry horizon, rollback past anchor without new entries for that player, seat user change, or explicit `Clear` / dismissing all items.
        - **Not** cleared by other players' actions or reveals in Undo-Vote replay (so multi-player replay works in hidden-info games after table-approved rollbacks; any queued step that is now illegal simulates as `blocked` on the client).
        - For the holder's _own_ instructed action (`isInstructedAction` by `playerId`), clear `replay` (matching `gameRedo.ts`, since an instruction takes over their turn).
4. **Hidden-information (`protectedInformation`) games:** Supported from day 1 using per-player `ActionProjector.project` (storing the **projected** action, never raw canonical fields) and `userTopic` delivery. Spectators and Host View never receive replay state.

---

## 2. Host vs. Client Responsibility Split

Respecting [ADR 0004 (Game UI Host Bridge Contract)](adr/0004-game-ui-host-bridge-contract.md) and [ADR 0013 (Actions carry the runs a client solved)](adr/0013-actions-carry-client-solved-runs.md):

| Responsibility                                                                             | Owner      | Rationale                                                                                |
| ------------------------------------------------------------------------------------------ | ---------- | ---------------------------------------------------------------------------------------- |
| Capturing undone `User` actions per player on `persistReversal`                            | **Host**   | Only the host observes Undo Votes for other/offline players and persists across reloads. |
| Persisting, merging, expiring, dismissing, and clearing queues                             | **Host**   | Single authoritative source of truth across tabs/devices.                                |
| Per-player action projection & `userTopic` delivery                                        | **Host**   | Prevents any hidden-info leakage between players or spectators.                          |
| Local simulation (`planReplay`: `runnable` / `resolving` / `blocked` / `pending`)          | **Client** | Avoids running game engines on the backend.                                              |
| Title-specific bridges (`FinishTrack` / `FinishStations`) & WASM autorouting (`RunTrains`) | **Client** | Mandatory per ADR 0013 (WASM autorouter only runs in clients).                           |
| Action row descriptions (`describeActionRow`) & popover UI                                 | **Client** | Title-specific UI stays in the Game UI artifact (`18xx-ui`, etc.).                       |
| `GameStorage.Local`, hotseat, and Exploration queues                                       | **Client** | No host persistence exists for local/exploration play.                                   |

**Zero game-logic runtime changes:** Replay metadata never enters `GameAction` or `GameState` schemas, so no title needs a Logic Artifact major bump.

---

## 3. Data Model (`libs/common` & `libs/backend-services`)

Promote the shared replay types and pure transition helpers into `@tabletop/common` (e.g., `libs/common/src/game/model/playerReplay.ts`).

### Stored & Wire Shape

To preserve exact parity with `GameSession` (which can hold a linear `Redo` head **and** a dormant `Replay` queue simultaneously — e.g., when a player replays `b1` and then undoes `b1` while `b2` shares `b1`'s `machineState`), store `redo` and `replay` as **two separate optional lists** inside the player's replay state:

```ts
export const MAX_REPLAY_ENTRIES = 50
export const MAX_REPLAY_UNCOMPRESSED_BYTES = 64 * 1024

/** Two-part lexicographic revision: survives doc deletes and concurrent dismiss/clear races. */
export type ReplayRevision = {
    /** Monotonic per-game epoch bumped on StoredGame whenever a game transaction mutates replay state. */
    epoch: number
    /** Monotonic per-doc sequence bumped on dismiss/clear within the same epoch. */
    seq: number
}

export type PlayerReplayEntry = {
    /**
     * Patch-stripped (`withoutActionPatches`) and (for hidden-info games) player-projected
     * original User action. Keeps `id`, `metadata` (needed by `describeActionRow`), and
     * `instructedRuns` (needed by client `planReplay` simulation per ADR 0013).
     * Client derives resubmittable `action = resubmittable(recorded)` in memory.
     */
    recorded: GameAction
    /** Canonical `GameState.machineState` immediately before this action executed. */
    machineState?: string
}

export type PlayerReplayBranch = {
    remaining: PlayerReplayEntry[]
    /** Post-undo `GameState.actionCount` at which this branch was anchored. */
    anchorActionIndex: number
    /** ID of the last User run's first action strictly before `anchorActionIndex` (if any), for ADR 0008 anchor remapping. */
    anchorPrecedingRunId?: string
}

export type PlayerReplayState = {
    playerId: string
    /** Seat owner at capture time; mismatch on read (seat handover / anonymization) ignores & treats as empty. */
    userId: string
    /** Active linear Redo stack (shown as Redo while non-empty). */
    redo?: PlayerReplayBranch
    /** Conditional Replay queue (shown as Replay when `redo` is absent). */
    replay?: PlayerReplayBranch
    revision: ReplayRevision
    updatedAt: Date
}
```

**Why store only `recorded` (not both `recorded` and `action`)?**
In `libs/frontend-components/src/lib/model/gameRedo.ts`, `resubmittable(recorded)` is purely derived from `recorded` (`unprocessed(recorded)` minus `updatedAt` and `supersedesActionId`). Storing only `recorded` halves document size, Redis memory, and JSON serialization cost.

**Blob encoding in Firestore:**
Persist `games/{gameId}/replay/{playerId}` using a new `StoredJson<PlayerReplayState>` instance (`storedReplay = new StoredJson<PlayerReplayState>('replayData', 'replayZstd', 'store.replay')` in `libs/backend-services/src/persistence/firestore/storedJson.ts`, alongside `storedState` and `storedActions`). Storing entries as a single zstd-compressed blob avoids Firestore's 40,000 index-entry limit and 1 MiB nested-map overhead on 50 complex actions.

### Internal Metadata on `StoredGame` (Never Leaked on the Wire)

Add two **internal-only** fields to `StoredGame` (`libs/backend-services/src/persistence/model/storedGame.ts`):

```ts
export type StoredReplayHolder = {
    hasRedo: boolean
    hasReplay: boolean
    /** Lowest anchor index across `redo` / `replay` so undo & supersede can decide keep/delete with 0 doc reads. */
    anchorActionIndex: number
    /** Preceding user-run id for O(1) ADR 0008 declaration-superseding remap without reading the replay doc. */
    anchorPrecedingRunId?: string
    /** Read-free expiry horizons. */
    expiresAfterActionCount: number
    expiresAt: Date
}

// Added to StoredGame only:
replayEpoch?: number
replayHolders?: Record<string, StoredReplayHolder>
```

**Critical wire-stripping requirement (avoiding leaks):**
`normalizeGame` (`gameStore.ts:2299-2303`) only runs `Value.Convert` + `Value.Default` (it strips nothing), and `Value.Clean(GameWithoutState)` only runs in `omitGameState` (`game.ts:111-117`), which does **not** cover `GET /get/:gameId`, `/games/mine`, `update`, `join`, or `decline`.

- Therefore:
    1. **Always strip `replayHolders` and `replayEpoch`** in `FirestoreGameStore`'s `Game`-returning methods (`findGameById`, `findGamesById`, `readGames`, `readGameData`'s `reader.game`, etc.) before returning a `Game` object to callers.
    2. **Expose replay metadata separately** over the same cached `StoredGame` entry via:
        - `GameDataReader.replayHolders` / `GameDataReader.replayEpoch` (inside `readGameData`), and
        - A dedicated store accessor (e.g., `findGameReplayMetadata(gameId)`) reading the same `GameCacheKeys.game(gameId)` Redis entry for `getGameEtagForUser` and `checkSync`.
    3. **Use dotted-path updates with `undefined`** (never `FieldValue.delete()` directly inside the object passed to `createUpdateDocument`, because `createUpdateDocument` calls `structuredClone` at `gameStore.ts:2495-2503` and converts `undefined` properties to `FieldValue.delete()`).
    4. **Never copy** `replayHolders` or `replayEpoch` in `writeFullGameData` / `gameFork`.

---

## 4. State Transition Rules

### A. Capture & Merge on `persistReversal` (`undoAction`, `resolveUndoVote`, `adminUndo`, `supersedeDeclaration`)

**Plumbing:** `supersedeDeclaration` (`gameService.ts:1980-1992`) calls `persistReversal` directly rather than `reverseActions`. Therefore, pass an explicit `reversalKind: 'undo' | 'undoVote' | 'adminUndo' | 'supersede'` through **`persistReversal` -> `undoActionsFromGame`**.

**Best-effort capture guarantee:** Any error during replay entry projection, serialization, or exceeding `MAX_REPLAY_UNCOMPRESSED_BYTES` logs a warning and drops the affected player's queue rather than failing the undo transaction itself.

#### 1. Skip capture when inapplicable

If `game.hotseat` is `true`, or the title's published UI does not declare the `replay` capability, skip capture (and if `replayHolders` is empty, do 0 replay ops).

#### 2. Declaration Replacement (`reversalKind === 'supersede'`, ADR 0008)

- Do **not** capture the superseded declaration as a replayable entry.
- Let `firstRemovedIndex = actions[0].index`.
- Inspect `existingGame.replayHolders` (already in memory — **0 extra reads** for holders unaffected by the replacement):
    - If `firstRemovedIndex >= holder.anchorActionIndex`: unaffected (**0 reads, 0 writes**).
    - If `firstRemovedIndex < holder.anchorActionIndex`: remap `anchorActionIndex` by finding `holder.anchorPrecedingRunId` in `[...retainedActions, ...processedRedoneActions]` and computing the index immediately after that run's regenerated cascade.
        - If found: update `anchorActionIndex` on `replayHolders[pid]` and inside `replay/{pid}` (point-read + write only for holders whose anchor actually shifted).
        - If not found (that run was removed): blind-delete `replay/{pid}` and remove from `replayHolders`.

#### 3. Real Undo (`reversalKind: 'undo' | 'undoVote' | 'adminUndo'`)

- **Capture during `reverseActions`:**
    - Build `reappliedIds = new Set(processedRedoneActions.map((a) => a.id))` (using **actually reapplied** `processedRedoneActions`, not candidate `redoActions`, because `reapplyDeclaration` can return nothing at `gameService.ts:2770`).
    - During the existing `actions.toReversed()` loop, record `machineStateBefore.set(action.id, gameState.machineState)` after each `gameEngine.undoProcessedAction`.
    - Group qualifying `ActionSource.User` actions (not in `reappliedIds`, not `isInstructedAction`) chronologically **by `action.playerId`**.
    - **Hidden-info projection (when `visibility !== undefined`):** Project each qualifying `User` action **once** via `visibility.action.project(withoutActionPatches(action), { kind: 'player', playerId: action.playerId }, { config })` (no before/after state required — see `actionProjector.ts:113-131`).
        - Store the **projected** action as `entry.recorded` (preventing field-level protected data and hidden `metadata` from leaking to the actor).
        - Drop any action projecting to `RedactedActionType` (and for single-player `'undo'`, match `gameRedo.ts:95` by returning empty if any own action in the undone window was redacted or instructed).
- **Prefix comparison (using `firstRemovedIndex`, NOT `postUndoIndex`):**
    - Let `firstRemovedIndex = actions[0].index` (the earliest removed action index before any reapplied standing declarations / simultaneous-group actions).
    - Let `postUndoIndex = updatedState.actionCount` (the new anchor index after reapplied actions).
    - Let `postUndoPrecedingRunId` be the first action ID of the last User run in `[...retainedActions, ...processedRedoneActions]` (if any).
    - Let `isMultiPlayerUndo = reversalKind === 'undoVote' || (reversalKind === 'adminUndo' && capturedByPlayer.size > 1)`.
- **Per-player merge inside `undoActionsFromGame`:**
    - **Holders in `existingGame.replayHolders` NOT in `capturedByPlayer`:**
        - Decide purely from `existingGame.replayHolders[pid]` (**0 Firestore reads**!):
            - If expired (`postUndoIndex > holder.expiresAfterActionCount` or `now > holder.expiresAt`): blind-delete `replay/{pid}`, remove from `replayHolders`.
            - Else if `firstRemovedIndex < holder.anchorActionIndex`: rollback crossed below this player's anchor without containing any of their actions -> blind-delete `replay/{pid}`, remove from `replayHolders`.
            - Else if `holder.hasRedo && !holder.hasReplay`: another player's undo ends linear `Redo` -> blind-delete `replay/{pid}`, remove from `replayHolders`.
            - Else if `holder.hasRedo && holder.hasReplay`: point-read `replay/{pid}`, clear `redo` while keeping `replay`, bump `(epoch, 0)`.
            - Else (`!holder.hasRedo && holder.hasReplay`, and `firstRemovedIndex >= holder.anchorActionIndex`): **keep untouched (0 reads, 0 writes)**!
    - **Players in `capturedByPlayer` (`newlyUndone.length > 0`):**
        - Point-read existing `replay/{pid}` (via single batched `transaction.getAll`) ONLY if `pid in existingGame.replayHolders` and not expired.
        - Check `existing.userId === seat.userId`; if mismatched, treat `existing` as absent.
        - **If `isMultiPlayerUndo`:**
            - Merge directly into `replay` (clearing `redo`):
                - If `existing?.replay` and `firstRemovedIndex >= existing.replay.anchorActionIndex`: stitch tail via `unreachedReplayTail(existing.replay, newlyUndone)` (same `machineState` matching as `gameRedo.ts`, plus the `sameRunIds` fallback mapped to `firstRemovedIndex >= existing.replay.anchorActionIndex && postUndoIndex === existing.replay.anchorActionIndex`).
                - Else if `existing?.replay` and `firstRemovedIndex < existing.replay.anchorActionIndex`: prepend `[...newlyUndone, ...existing.replay.remaining]`.
                - Else: `newlyUndone`.
            - Cap at `MAX_REPLAY_ENTRIES` and `MAX_REPLAY_UNCOMPRESSED_BYTES`.
            - Set `replay = { remaining: merged, anchorActionIndex: Math.min(postUndoIndex, existing?.replay?.anchorActionIndex ?? postUndoIndex), anchorPrecedingRunId }`, `redo = undefined`.
        - **If single-player `'undo'` (or single-player `'adminUndo'`):**
            - Preserve the exact two-list model from `GameSession`:
                - `nextRedo = existing?.redo && firstRemovedIndex >= existing.redo.anchorActionIndex ? [...newlyUndone, ...existing.redo.remaining] : newlyUndone` (capped at `MAX_REPLAY_ENTRIES`).
                - Keep `existing?.replay` **dormant and untouched** if `firstRemovedIndex >= existing.replay.anchorActionIndex`; if `firstRemovedIndex < existing.replay.anchorActionIndex`, drop `existing.replay` (it will merge lazily via `replayQueueFromUndone` if the player diverges).
                - Set `redo = { remaining: nextRedo, anchorActionIndex: postUndoIndex, anchorPrecedingRunId: postUndoPrecedingRunId }`.
- **Revision update:** Bump `newEpoch = (existingGame.replayEpoch ?? 0) + 1` once on `games/{gameId}` whenever any replay doc was written or deleted in the transaction, and stamp `{ epoch: newEpoch, seq: 0 }` on every written doc (and on every cleared notification).

### B. Advance on `applyActionToGame`

Add an optional, non-canonical sibling field to `actionRequestSchema` (`libs/common/src/game/api/titleRequestSchemas.ts`):

```ts
export type ActionReplayContext =
    | { kind: 'redo'; undoneActionId: string }
    | { kind: 'replayStep'; undoneActionId: string }
    | { kind: 'replayBridge' }
```

Inside `addActionsToGame`:

1. **Fast exit (no active replay):** If `!existingGame.replayHolders` or empty, do **0 replay reads and 0 replay writes**.
2. **Game ended (`newState.result !== undefined`, including `callGame`):** Blind-delete `replay/{pid}` for all `pid` in `existingGame.replayHolders`, bump `replayEpoch`, and remove `replayHolders` on `games/{gameId}` (**0 reads**).
3. **Expiry sweep (0 reads):** For any `pid` in `existingGame.replayHolders` whose `newState.actionCount > holder.expiresAfterActionCount` or `now > holder.expiresAt`, blind-delete `replay/{pid}` and remove from `replayHolders`.
4. **Other players (`pid !== actingPlayerId`):**
    - Check whether the submitted actions are exempt from clearing another player's Redo: standing declarations or actions in the same simultaneous group (matching `playerUndo.ts:45-53`, `:194-206`).
    - If **not exempt** and `holder.hasRedo`:
        - If `!holder.hasReplay`: blind-delete `replay/{pid}` (**0 reads**), remove from `replayHolders`, bump `replayEpoch`.
        - If `holder.hasReplay`: point-read `replay/{pid}`, clear `redo`, keep `replay`, update `replayHolders[pid].hasRedo = false`, bump `replayEpoch`.
    - If `!holder.hasRedo` (`replay`-only): **do nothing (0 reads, 0 writes)**.
5. **Acting player (`actingPlayerId in existingGame.replayHolders`):**
    - Point-read `replay/{actingPlayerId}` (if doc is absent or `doc.userId !== user.id`, remove from `replayHolders` and stop).
    - Let `revealed = storedActions.some((a) => a.revealsInfo)` and `instructed = storedActions.some((a) => isInstructedAction(a))`.
    - **Case 1: `doc.redo` is present:**
        - If `replayContext?.kind === 'redo'` and `doc.redo.remaining[0]?.recorded.id === replayContext.undoneActionId` and `!revealed` and `!instructed`:
            - Consume head (`doc.redo.remaining.slice(1)`), advance `doc.redo.anchorActionIndex = newState.actionCount`. Clear `doc.redo` if empty.
        - Else if `revealed || instructed`:
            - Clear `doc.redo` (and if `instructed`, clear `doc.replay` too).
        - Else (diverging manual action):
            - Port `replayQueueFromUndone(doc.redo, doc.replay)` faithfully (including the `remaining.length === 1` rule that avoids running `unreachedReplayTail`, and the `postUndoIndex === anchorActionIndex` check matching `sameRunIds`).
            - Set `doc.replay = promoted`, `doc.redo = undefined`.
    - **Case 2: `doc.redo` is absent and `doc.replay` is present:**
        - If `instructed`: clear `doc.replay`.
        - Else if `replayContext?.kind === 'replayBridge'`: leave `doc.replay` unchanged (**0 writes**!).
        - Else if `replayContext?.kind === 'replayStep'`: slice `doc.replay.remaining` past `replayContext.undoneActionId`; clear `doc.replay` if empty.
        - Else (manual action): leave `doc.replay` unchanged (**0 writes**!).
    - If both `doc.redo` and `doc.replay` are now undefined: delete `replay/{actingPlayerId}`, remove from `replayHolders`, bump `replayEpoch`.
    - Else if modified: write updated doc with `{ epoch: newEpoch, seq: 0 }`, refresh `replayHolders[actingPlayerId]`, bump `replayEpoch`.

### C. Direct Mutations (`dismiss` / `clear`)

Both endpoints verify the caller is seated at `playerId` in `gameId` (via cached `findGameById`), and run a **single-document transaction** on `games/{gameId}/replay/{playerId}` wrapped in `cacheService.lockWhileWriting([GameCacheKeys.playerReplay(gameId, playerId)], ...)`. Neither writes to `games/{gameId}`.

- **`dismiss(gameId, playerId, userId, actionId, expectedRevision, trimBeforeIndex?)`:**
    - `expectedRevision: ReplayRevision` is **required** (prevents `trimBeforeIndex` or stale dismisses from mutating a newly merged queue).
    - Read `replay/{playerId}`. If absent, `doc.userId !== userId`, or `!sameRevision(doc.revision, expectedRevision)`: return `{ conflict: true, replayState: currentOrNull }`.
    - Compute `start = trimBeforeIndex ?? 0`; `remaining = doc.replay.remaining.slice(start).filter((e) => e.recorded.id !== actionId)`.
    - Next revision: `{ epoch: doc.revision.epoch, seq: doc.revision.seq + 1 }`.
    - If `remaining.length === 0 && !doc.redo`: delete `replay/{playerId}` and return `{ replayState: null, revision }`.
    - Else write updated doc with `revision` and return `{ replayState, revision }`.
- **`clear(gameId, playerId, userId, expectedRevision)`:**
    - `expectedRevision: ReplayRevision` is **required** (so a stale `clear` cannot wipe a queue freshly written by a concurrent undo).
    - Read `replay/{playerId}` inside the single-doc transaction. If absent, `doc.userId !== userId`, or `!sameRevision(doc.revision, expectedRevision)`: return current state without deleting.
    - Delete `replay/{playerId}` and return `{ replayState: null, revision: { epoch: doc.revision.epoch, seq: doc.revision.seq + 1 } }`.

---

## 5. Transactionality, Database Operations & Backend Processing Audit

### A. Transactionality & Cache Coherence

1. **Point reads only — no subcollection range queries in hot transactions:**
    - All reads inside `addActionsToGame` and `undoActionsFromGame` target explicit `games/{gameId}/replay/{playerId}` document references derived from `existingGame.replayHolders` and `capturedByPlayer`, executing before any writes.
2. **Isolation of `dismiss`/`clear` from `games/{gameId}`:**
    - `dismiss` and `clear` never write `games/{gameId}` and never lock `GameCacheKeys.game(gameId)` or `GameCacheKeys.revision(gameId)`.
    - Concurrent `dismiss`/`clear` vs. `addActionsToGame`/`undoActionsFromGame` on the **same** player's doc serialize cleanly on `games/{gameId}/replay/{playerId}` via Firestore + `expectedRevision` checks (another player's blind delete may wait on a dismiss lock, but does not abort gameplay).
3. **Redis cache coherence (`CacheWriteLocks` + `readConsistently`):**
    - Key: `GameCacheKeys.playerReplay(gameId, playerId)` (TTL = `STATE_CACHE_SECONDS`).
    - Do **not** invent a custom `{ empty: true }` sentinel — `cachingGet` already caches absence as `N:` (`cacheService.ts:123`, `:574`).
    - In `addActionsToGame` and `undoActionsFromGame`: call `await locks.addKeys(mutatedReplayKeys)` inside `this.writeGame(...)` before committing.
    - **Do NOT add `playerReplay` to `readConsistently` watch keys:** `readConsistently` fixes watch keys before `read` runs (before `replayHolders` is known), and watching a value key trips `EXEC` whenever `cachingGet` writes a read token (`cacheService.ts:401-426`), causing unnecessary full-game fallback transactions. `etag-{gameId}` already guards all game-transaction mutations; read `playerReplay` via `cachingGet` on the fast path and via `transaction.get` inside the fallback transaction through a `GameDataReader.playerReplay(playerId)` method.
    - **Post-write cache warming (optional optimization):** Because `lockWhileWriting` leaves locked keys cold (`cacheService.ts:476-514`), optionally warm `playerReplay(gameId, pid)` alongside `refillGameCache` (`gameStore.ts:2358-2368`) after commits so the very next 304 ETag check hits Redis instead of Firestore.
4. **Lifecycle cleanup (exact repo integration points):**
    - **Deletion (`FirestoreGameStore.deleteGame`, `gameStore.ts:426-462`):** `recursiveDelete` already deletes subcollections; derive `playerReplay` cache keys from `replayHolders` and pass them to `locks.addKeys` (0 extra queries).
    - **Fork (`libs/common/src/game/engine/gameFork.ts` + `writeFullGameData`, `gameStore.ts:464-523`):** Explicitly strip `replayHolders` and `replayEpoch` before writing the forked game.
    - **Seat handover / tournament substitution / account anonymization (`updateGame`, `rewriteSeats` at `gameStore.ts:1541`):** Because `userId` is stamped inside every `PlayerReplayState`, any seat whose `userId` changes automatically ignores the old doc on read and cleans it up on the next write — zero extra hooks needed across handover paths.

### B. Realistic Database & Cache Operations Budget

| Operation                                    | Common Case (`replayHolders` empty)                                                                                      | Active Replay Case                                                                                                                                                                                                                                                                                                                                                                     |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`applyAction` (normal move)**              | **+0 Firestore reads, +0 writes, +0 Redis ops**                                                                          | If acting player in `replayHolders`: **+1 sequential Firestore point read** (after `readGameAndState`); **+0 writes** for manual/bridge moves in `'replay'` mode; **+1 write/delete** + **+1 Redis `locks.addKeys` round** (WATCH/MGET/MULTI/EXEC) when mutating. Other `'replay'` holders: **+0 ops**. Other `'redo'` holders (non-exempt): **+0 reads, +1 blind delete** + lock key. |
| **`applyAction` (game ends / expiry)**       | **+0 reads, +0 writes, +0 Redis ops**                                                                                    | **+0 reads**, `+k` blind deletes + `locks.addKeys` for expired/cleared keys.                                                                                                                                                                                                                                                                                                           |
| **`GET /get/:gameId` (304 ETag hit)**        | **+0 Firestore reads, +0 Redis ops**                                                                                     | **+1 Redis GET** (`playerReplay`); **+0 Firestore reads** on warm cache (**+1 point read + 2 lock rounds** on cold cache right after mutation unless warmed).                                                                                                                                                                                                                          |
| **`GET /get/:gameId` (200 load)**            | **+0 Firestore reads, +0 Redis ops**                                                                                     | **+2 Redis GETs** (`getGameEtagForUser` + `getGameForUser`, or 1 if passed via request context); **+0 Firestore reads** on warm cache (+1 on cold cache).                                                                                                                                                                                                                              |
| **`checkSync` (`InSync`)**                   | **+0 Firestore reads, +0 Redis ops**                                                                                     | If client `replayRevision` matches cached `replayEpoch` (or absent): **+0 Firestore reads, +0–1 Redis GET**. If mismatched: **+1 Redis GET** (or +1 point read on cold cache) to return updated state.                                                                                                                                                                                 |
| **`undoAction` (single-player)**             | **+0 reads** (or +1 point read if chaining own undo), **+1 write** (`replay/{pid}`), **+1 lock key** + 1 publish         | Same; other `'replay'` holders checked via `replayHolders.anchorActionIndex` with **0 doc reads**.                                                                                                                                                                                                                                                                                     |
| **`resolveUndoVote` (`k` affected players)** | **+0 to `k` point reads** (single batched `transaction.getAll`), **`+k` writes**, **`+k` lock keys**, **`+k` publishes** | Same (rare cold path).                                                                                                                                                                                                                                                                                                                                                                 |
| **`supersedeDeclaration`**                   | **+0 ops**                                                                                                               | **+0 reads/writes** when `firstRemovedIndex >= holder.anchorActionIndex`; otherwise point-read + write only for shifted holders.                                                                                                                                                                                                                                                       |
| **`dismiss` / `clear`**                      | N/A                                                                                                                      | **1 cached `findGameById`** (auth) + **1 point read + 1 write/delete** on `replay/{pid}` (single-doc tx, 0 writes to `games/{gameId}`) + `lockWhileWriting` + 1 `UpdateReplay` publish.                                                                                                                                                                                                |
| **`deleteGame`**                             | **+0 ops**                                                                                                               | `recursiveDelete` already covers subcollection; `+k` cache keys in `locks.addKeys`.                                                                                                                                                                                                                                                                                                    |

### C. Backend Processing & Payload Safeguards

1. **Zero full-history loading:** `anchorActionIndex` + `anchorPrecedingRunId` live on `replayHolders` and `PlayerReplayBranch`. Neither `applyActionToGame` nor `persistReversal` ever loads all action chunks.
2. **Zero `GameEngine` replay simulation on backend:** All `planReplay` simulation, bridging, and WASM autorouting stay on the client.
3. **Standalone single-pass hidden-info projection:** `visibility.action.project(action, perspective, { config })` needs no state reconstruction; open-info games (all 18xx) do **0** projection work.
4. **Compressed storage + hard caps:** `MAX_REPLAY_ENTRIES = 50`, `MAX_REPLAY_UNCOMPRESSED_BYTES = 64 KiB`, zstd blob encoding via `StoredJson`, storing only `recorded` (no duplicate resubmittable copy). Decode cost is one small zstd decompress + `JSON.parse` only when the acting player actually has an active replay doc.
5. **Compact delta updates on step/dismiss/clear:** Full `PlayerReplayState` is sent on load, undo capture, and resync; step consumption (`applyAction`) and `dismiss`/`clear` can return/publish compact deltas (`{ kind: 'consumedThrough', actionId, revision }`, `{ kind: 'dismissed', actionId, trimBeforeIndex, revision }`, `{ kind: 'cleared', revision }`) alongside the full-state fallback to avoid quadratic payload growth over multi-step replays.

---

## 6. Wire & API Contracts (Additive per ADR 0004)

### HTTP Endpoints

1. **`GET /api/v1/game/get/:gameId`** (`apps/backend/src/app/routes/api/game/get.ts`):
    - Response (`GameRepresentation`):
        - `hostReplaySupported?: true` — **backend capability advertisement** (clients ONLY send `replayContext` and use host replay endpoints when the backend advertises this, protecting against 400s if a backend rolls back since `actionRequestSchema` has `additionalProperties: false` at `titleRequestSchemas.ts:6-11`).
        - `replayState?: PlayerReplayState` — only for the authenticated viewer's own seat; omitted for spectators, hotseat, Host View, or empty.
        - `replayRevision?: ReplayRevision` — current `{ epoch, seq }` even when `replayState` is absent, so `checkSync` can detect changes accurately.
    - ETag (`createGameRepresentationEtag`): when `replayHolders?.[playerId]` exists, mix the viewer's `replayRevision` into the per-user ETag hash. When absent, ETag computation is untouched.
2. **`POST /game/:titleId/action/:actionType`** (`apps/backend/src/app/routes/titleSpecific/action.ts`):
    - Request body (`actionRequestSchema`): optional `replayContext?: ActionReplayContext`.
    - Response (`ActionResultsRepresentation`): optional `replayUpdate?: PlayerReplayUpdate` (full state, delta, or `{ kind: 'cleared', revision }`, omitted when unchanged).
3. **`POST /game/:titleId/undo`** (`apps/backend/src/app/routes/titleSpecific/undo.ts`):
    - Response (`UndoResultsRepresentation`): optional `replayUpdate?: PlayerReplayUpdate` (for caller's seat).
4. **`POST /api/v1/game/checkSync`** (`apps/backend/src/app/routes/api/game/checkSync.ts`):
    - Request body: optional `replayRevision?: ReplayRevision`.
    - Response (`GameSyncRepresentation`): optional `replayUpdate?: PlayerReplayUpdate` returned whenever the server's revision for the caller's seat differs from the client's `replayRevision` (even when `status === GameSyncStatus.InSync`), giving missed SSE notifications a clean resync path.
5. **New title-agnostic replay routes** (`apps/backend/src/app/routes/api/game/replay.ts`):
    - `POST /api/v1/game/:gameId/replay/dismiss`
        - Body: `{ actionId: string, expectedRevision: ReplayRevision, trimBeforeIndex?: number }`
        - Auth: verified active user seated in `gameId`.
        - Response: `{ status: 'ok', payload: { replayUpdate: PlayerReplayUpdate, conflict?: boolean } }`
    - `POST /api/v1/game/:gameId/replay/clear`
        - Body: `{ expectedRevision: ReplayRevision }`
        - Auth: verified active user seated in `gameId`.
        - Response: `{ status: 'ok', payload: { replayUpdate: PlayerReplayUpdate, conflict?: boolean } }`

### Realtime Notifications (Dedicated Category — Safe for Deployed Frontends)

**Important:** Do **not** publish replay updates under `NotificationCategory.Game` without a `game` object — deployed Site Frontends (`apps/frontend/src/lib/stores/followedGames.svelte.ts:181-183`) dereference `notification.data.game.id` for every `NotificationCategory.Game` notification and would throw.

Add a new top-level `NotificationCategory.Replay = 'replay'` in `libs/common/src/site/notifications/notification.ts` (older frontends ignore unknown categories safely):

```ts
export enum ReplayNotificationAction {
    Update = 'update'
}

export const ReplayNotificationUpdateData = Type.Object({
    gameId: Type.String(),
    update: PlayerReplayUpdate // { kind: 'replace', state } | { kind: 'cleared', revision } | delta
})
```

- Published **exclusively** to `userTopic(player.userId)` (never `gameTopic`).

---

## 7. Frontend Integration

1. **`TabletopApi` & `RemoteApiService`** (`libs/frontend-components/src/lib/network/tabletopApi.svelte.ts`):
    - Plumb optional `hostReplaySupported`, `replayState`, `replayRevision`, and `replayUpdate` through `GameLoadResult`, `ApplyActionResponse`, `UndoActionResponse`, and `CheckSyncResponse`.
    - Accept optional `replayContext` in `applyAction(game, action, options?)` and optional `replayRevision` in `checkSync(...)`.
    - Add optional methods `dismissReplayAction?(gameId, actionId, expectedRevision, trimBeforeIndex?)` and `clearReplay?(gameId, expectedRevision)`.
2. **Site Frontend (`apps/frontend`)**:
    - `GameService.loadGame` passes `hostReplaySupported`, `replayState`, and `replayRevision` into the `GameSession` constructor (all optional per ADR 0004).
    - Register `NotificationCategory.Replay` pass-through in the notification dispatcher so `GameNotifications` receives it without affecting `followedGames`.
3. **`GameSession`** (`libs/frontend-components/src/lib/model/gameSession.svelte.ts`):
    - **Mode selection:**
        - `usesHostReplay = this.hostReplaySupported && this.submitsToHost(context) && !context.game.hotseat && this.api.dismissReplayAction !== undefined && !this.actsThroughHostView(context)`.
        - Local, hotseat, Exploration, or older-backend/older-host sessions automatically keep the existing in-memory `undoneActionsByGameId` / `replayQueueByGameId` code path.
    - **Hydration & sync:**
        - Hydrate `doc.redo` and `doc.replay` into the existing `UndoneAction` shape (`action = resubmittable(entry.recorded)`) so `planReplay`, `ReplayPopover`, and `18xx-ui`'s `ReplayModule` work without structural UI changes.
        - Guard all incoming HTTP and realtime `PlayerReplayUpdate`s with lexicographic revision comparison (`compareRevision(incoming, local) > 0`).
        - Apply optimistic updates on `redo`, `replayThrough`, `dismissReplayAction`, and `clearReplay`; on error or `conflict: true`, reconcile to the server's returned state (or `checkSync`).
        - Pass `replayContext` (`redo`, `replayBridge`, `replayStep`) on `applyAction(...)`, and send `hostReplayRevision` on `checkSync(...)`.
4. **Title UI (`libs/18xx-ui`)**:
    - Declare `'replay'` in `UiDefinition.info.clientCapabilities` for titles adopting Replay.
    - No structural UI changes required: `TurnActions`, `ReplayPopover`, and `ReplayModule` already consume `gameSession.redoableAction` and `gameSession.replayPlan`.

---

## 8. Phased Implementation & Rollout Plan

### Phase 1 — Shared Model & Pure State Machine (`libs/common`)

- Add `libs/common/src/game/model/playerReplay.ts` with `ReplayRevision`, `PlayerReplayEntry`, `PlayerReplayBranch`, `PlayerReplayState`, `PlayerReplayUpdate`, `ActionReplayContext`, caps, lexicographic revision comparator, and pure two-list transition helpers (`mergeReplayOnUndo`, `remapReplayOnSupersede`, `advanceReplayOnAction`, `dismissReplayEntry`).
- Add optional `replayContext` to `actionRequestSchema` (`titleRequestSchemas.ts`) and `NotificationCategory.Replay` to `notification.ts`.
- Unit tests: single-player undo/redo/diverge, two-list preservation (replay `b1` -> undo `b1` when `b2` shares `machineState`), multi-player Undo Vote (A -> B -> C), multi-player Admin Undo, `firstRemovedIndex` vs `postUndoIndex` with reapplied declarations, ADR 0008 declaration replacement anchor remapping, standing-declaration / simultaneous-group exemption, expiry horizons, and byte/entry caps.

### Phase 2 — Backend Persistence, Service, Routes & Notifications (`libs/backend-services`, `apps/backend`)

- Add `storedReplay` (`StoredJson` zstd codec) in `storedJson.ts`, `GameCacheKeys.playerReplay`, and internal `replayHolders` / `replayEpoch` on `StoredGame` (strictly stripped from all `Game`-returning store methods; exposed via `GameDataReader` and dedicated metadata accessor).
- Implement `games/{gameId}/replay/{playerId}` handling inside `FirestoreGameStore.undoActionsFromGame`, `addActionsToGame`, `dismissPlayerReplay`, `clearPlayerReplay`, `findPlayerReplay`, `deleteGame` (cache lock keys), and `writeFullGameData` (strip fields on fork).
- Wire `GameService.persistReversal` (with `reversalKind` + best-effort capture + standalone `ActionProjector.project` storing projected actions), `applyActionToGame`, `getGameForUser` + `getGameEtagForUser` (advertising `hostReplaySupported: true`), `checkSync` (revision-based resync), and `NotificationCategory.Replay` publishes on `userTopic`.
- Add `apps/backend/src/app/routes/api/game/replay.ts` (`/dismiss`, `/clear`).
- Tests:
    - Wire-leak tests asserting `replayHolders` / `replayEpoch` never appear in `GET /get/:gameId`, `/games/mine`, `update`, `join`, or `decline`.
    - Backend integration tests: single-player undo/redo/diverge, 3-player Undo Vote + sequential replays, `supersedeDeclaration` anchor remapping, `userId` mismatch after seat handover, best-effort capture failure never aborting undo, and `checkSync` resync after missed notification.
    - Hidden-information tests verifying `recorded` stores the projected action (no protected field or hidden `metadata` leaks) and spectators/other players/Host View receive none.
    - Cache-coherence & DB-cost tests verifying 0 extra Firestore/Redis ops when `replayHolders` is empty, expiry pruning, and 0 `games/{gameId}` writes on `dismiss`/`clear`.

### Phase 3 — Frontend Plumbing (`libs/frontend-components`, `apps/frontend`)

- Wire `hostReplaySupported`, `replayState`, `replayRevision`, `replayUpdate`, `replayContext`, `dismissReplayAction`, `clearReplay`, and `NotificationCategory.Replay` across `TabletopApi`, `GameService`, `GameNotifications`, and `GameSession` (preserving local fallback when `hostReplaySupported` is absent).
- Client unit tests (optimistic rollback, `(epoch, seq)` ordering across delete/recreate, `checkSync` recovery, mixed-version fallback).
- Multi-account E2E test against `local-hosted-game`: 3 accounts play turns -> open & pass Undo Vote -> Player A diverges -> Player B reloads browser -> Player B replays undone moves including autorouted `RunTrains`.

### Phase 4 — Deployment Order (ADR 0004)

1. **Backend** (purely additive fields, routes, and `NotificationCategory.Replay`; older Site Frontends & UI artifacts unaffected).
2. **Site Frontend** (passes `hostReplaySupported`/`replayState`/`replayRevision`, routes `NotificationCategory.Replay`, exposes `dismissReplayAction`/`clearReplay` on `TabletopApi`).
3. **Game UI artifacts** (UI-only publication declaring `'replay'` capability for adopting titles, starting with 18xx; zero Logic Artifact bumps).

### Phase 5 (Optional Follow-Up) — Undo Popover -> Undo Vote Shortcut

- Allow the Undo popover (when a player's own undo reach ends before an earlier move) to offer a "Request Undo Vote…" action reusing the existing `/vote/undo/preview` + `/vote/undo/open` flow from `PlayerVoteStrip.svelte`.

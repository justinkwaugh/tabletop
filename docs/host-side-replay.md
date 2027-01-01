# Host-Side Redo and Conditional Replay

This document specifies how Redo and Conditional Replay state moves from the memory of a `GameSession` to the host backend so that:

- A passed **Undo Vote** (or an admin Undo) rolling back across several players' turns (Player A -> Player B -> Player C) fills **every affected player's** Replay queue, even if they were offline or on another device when the undo resolved. One of them can then change a move and the others can replay theirs.
- Single-player Undo / Redo / Conditional Replay survives page reloads, tab switches, and device changes.
- Hot-path gameplay (`applyAction`, `GET /get/:gameId`, `checkSync`) pays **no extra Firestore read or write and no extra Redis call** when no queue is active, and an idle Replay queue costs nothing on other players' actions or on its owner's plain moves.

Local-only games (`GameStorage.Local`), hotseat games (`game.hotseat === true`), and Explorations keep their queues in client memory with no host capture or network calls. They run the **same rule set** as the host (section 4), on an in-memory state. A session that plays every seat keeps one list for all of them, which adds a capture rule of its own (`undoneRedoRun`, section 7, Local mode).

---

## 1. Agreed Product Rules

1. **Initial mode by undo kind:**
    - **Ordinary single-player `undoAction`** (and an admin Undo that took back one player's moves): fills that player's `redo` list. Redo is strictly linear and single-step. It becomes `replay` only when the player diverges.
    - **`resolveUndoVote`, or an admin Undo that took back several players' moves:** fills every rolled-back player's `replay` list directly, so everyone sees all their undone moves in the Replay popover and can replay a prefix or skip and change individual steps.
2. **One rule set everywhere:** hosted, local, hotseat and Exploration play follow the same transitions. Conditional Replay has not shipped, so the run-id-anchored queue rules that `libs/frontend-components/src/lib/model/gameRedo.ts` held were retired in favour of the shared helpers rather than kept in parity.
3. **Lifetime of the two lists:**
    - **Linear `redo`** ends when its owner makes any other move, on any action that reveals information, on another player's User action (standing declarations and actions of the same simultaneous group are exempt, per `playerUndoRestriction` in `libs/common/src/game/engine/playerUndo.ts`), and on a rollback below its anchor that took none of its owner's moves.
    - **Conditional `replay`** survives other players' actions, reveals, and its owner's own divergent moves. This is what lets several players replay after a vote. A queued step that is no longer legal simulates as `blocked` on the client.
    - `replay` ends when its last step is replayed or dismissed, on `Clear`, and when the seat changes user. It outlasts every rollback, whoever's moves the rollback took: one that goes below its anchor moves the anchor to where the rollback left the history (`replayQueueAfterRollback`), so a player who undoes further back after a vote does not delete the other players' queues. It also outlasts its owner's own Instructed Actions: an auto pass or auto run playing one turn must not delete the moves queued for later turns.
    - `redo` also ends on its owner's own Instructed Action, since an instruction took over the turn it would have redone.
    - **Both lists end** when the game ends (including `callGame`) and at expiry.
4. **Expiry:** every holder carries two read-free horizons, `expiresAfterActionCount` (200 actions past the last capture) and `expiresAt` (30 days from the last change). Once either passes, the next game write deletes the queue without reading it.
5. **Title gating:** the host captures, and tells a client it keeps the lists, only for titles whose published UI declares the `replay` client capability (`GameClientCapability.Replay`, the pattern `calledGames` uses). Titles without a Redo button never pay storage or transaction cost, and a title that draws Redo from a UI Artifact published before this change keeps its lists in the client as before.
6. **Hotseat exclusion:** the host never captures or reads replay state when `game.hotseat` is `true`.
7. **Hidden information:** supported from the start. Each entry stores the action as projected for its own player (`ActionProjector.project`), never canonical fields, and updates are delivered on `userTopic` only. Spectators and Host View never receive replay state.

---

## 2. Host vs. Client Responsibility Split

Respecting [ADR 0004 (Game UI Host Bridge Contract)](adr/0004-game-ui-host-bridge-contract.md) and [ADR 0013 (Actions carry the runs a client solved)](adr/0013-actions-carry-client-solved-runs.md):

| Responsibility                                                                               | Owner      | Rationale                                                                   |
| -------------------------------------------------------------------------------------------- | ---------- | --------------------------------------------------------------------------- |
| Capturing undone `User` actions per player on `persistReversal`                              | **Host**   | Only the host observes Undo Votes for other or offline players.             |
| Persisting, merging, expiring, dismissing, and clearing queues                               | **Host**   | One authoritative copy across tabs and devices.                             |
| Per-player action projection and `userTopic` delivery                                        | **Host**   | Prevents hidden information reaching another player or a spectator.         |
| Local simulation (`planReplay`: `runnable` / `resolving` / `blocked` / `pending`)            | **Client** | The backend never runs a game engine to plan a replay.                      |
| Title-specific bridges (`FinishTrack` / `FinishStations`) and WASM autorouting (`RunTrains`) | **Client** | Required by ADR 0013: the autorouter only runs in clients.                  |
| Action row descriptions (`describeActionRow`) and the popover UI                             | **Client** | Title-specific UI stays in the Game UI artifact.                            |
| Queues of `GameStorage.Local`, hotseat, and Exploration play                                 | **Client** | No host persistence exists for them; they run the shared helpers in memory. |

**No game-logic runtime changes:** replay metadata never enters `GameAction` or `GameState`, so no title needs a Logic Artifact bump.

---

## 3. Data Model

### Shared types (`libs/common/src/game/model/playerReplay.ts`)

```ts
export const MAX_REPLAY_ENTRIES = 50
export const MAX_REPLAY_UNCOMPRESSED_BYTES = 64 * 1024

export type PlayerReplayEntry = {
    /**
     * The undone User action, patch-stripped (`withoutActionPatches`) and, for hidden-information
     * titles, projected for its own player. Keeps `id`, `metadata` (for `describeActionRow`) and
     * `instructedRuns` (for `planReplay`, ADR 0013). The client derives the action it resubmits.
     */
    recorded: GameAction
    /** `GameState.machineState` immediately before this action executed. */
    machineState?: string
}

export type PlayerReplayBranch = {
    remaining: PlayerReplayEntry[]
    /** `GameState.actionCount` of the history this list continues from. */
    anchorActionIndex: number
}

/** What the rule set works on. */
export type PlayerReplay = {
    /** Linear Redo stack; shown as Redo while present. */
    redo?: PlayerReplayBranch
    /** Conditional Replay queue; shown as Replay when `redo` is absent. */
    replay?: PlayerReplayBranch
}

/** What the wire carries: one player's queue and the revision it was last changed at. */
export type PlayerReplayState = PlayerReplay & { playerId: string; revision: number }

export type PlayerReplayUpdate =
    | { kind: 'replace'; state: PlayerReplayState }
    | { kind: 'cleared'; playerId: string; revision: number }

export type ActionReplayContext =
    { kind: 'redo'; undoneActionId: string } | { kind: 'replayStep'; undoneActionId: string }
```

Both lists exist because a player can hold a Redo head **and** a dormant Replay queue at once: replay `b1` from a queue, undo it, and `b1` is the Redo while `b2` waits in Replay.

Only `recorded` is stored. The action a client resubmits is derived from it (`resubmittable(recorded)` in `gameRedo.ts`), which halves the stored size.

Updates always carry the full state (`replace`) or nothing (`cleared`). Compact deltas are not part of this design; a queue is at most 50 entries.

### Revision

A revision is one integer per game, `replayEpoch` on the game document. Every transaction that changes any player's queue bumps it once and stamps the new value on each queue it changed. Because dismiss and clear are game transactions too (section 4.D), there is no second counter.

- A player who holds a queue reports the revision of their last change.
- A player who holds none reports the game's current `replayEpoch` (0 when it was never set).
- A client applies an incoming update only when its revision is greater than the one it holds.

### Stored shape (`libs/backend-services`)

The **holder** on the game document is the only home of everything except the entries:

```ts
export type StoredReplayHolder = {
    /** Seat owner at the last change; a different seat owner means the queue is not theirs. */
    userId: string
    revision: number
    expiresAfterActionCount: number
    expiresAt: number
    redo?: { anchorActionIndex: number; groupId?: string }
    replay?: { anchorActionIndex: number }
}

// Added to StoredGame only:
replayEpoch?: number
replayHolders?: Record<string, StoredReplayHolder>
```

`redo.groupId` is the `simultaneousGroupId` of the Redo head, which the same-simultaneous-group exemption needs.

The **replay document** `games/{gameId}/replay/{playerId}` holds only the entries and a stamp:

```ts
type StoredPlayerReplay = {
    /** Revision at which these entries were last written. */
    revision: number
    redo?: PlayerReplayEntry[]
    replay?: PlayerReplayEntry[]
}
```

It is one zstd blob through a new `StoredJson` instance (`storedReplay = new StoredJson<StoredPlayerReplay>('replayData', 'replayZstd', 'store.replay')` beside `storedState` and `storedActions` in `storedJson.ts`), which avoids Firestore's index-entry limit on 50 nested actions.

**The holder is the truth for which lists exist.** A list the holder does not name is ignored even if the document still has its entries, and is overwritten by the next write of that document. This lets another player's action end a Redo without touching the document.

The holder and the document always change in the same transaction, so they cannot drift. Anchors move without a document write (a Redo step, a declaration replacement).

There is **no Redis cache for the replay document**. It is read from Firestore inside transactions and on a full game load by a player who holds a queue. A cache can be added behind the same store read method later if read counts ask for it.

### Internal metadata never leaves the store

`Value.Clean(GameWithoutState)` only runs in `omitGameState`, which does not cover `GET /get/:gameId`, `/games/mine`, `update`, `join`, or `decline`, so the two fields must never be on a `Game` the store hands out. They are removed at the two places a stored game enters the process:

1. `gameConverter.fromFirestore`, which every Firestore read of a game goes through, and `normalizeGame`, which every Redis read goes through, call `detachHostFields`. It deletes `replayHolders`, `replayEpoch` and the `waitingPlans` of [planned Actions](#9-planned-actions) from the object and remembers them in module-level `WeakMap`s keyed by that object (`persistence/firestore/gameHostFields.ts`).
2. The store reads them back with `replayMetadataOf(game)` and `waitingPlansOf(game)`. Only the copy written to Redis gets them as fields again (`withHostFields`), so a cached game still carries its holders and no second Redis read is made.
3. Callers never see the metadata. `GameDataReader.playerReplay(playerId, knownRevision?)` answers with the player's lists and revision.
4. Game writes use `transaction.update`, so a write that does not name the two fields leaves them alone. `writeFullGameData` and `gameFork` build their documents from a `Game`, which cannot carry them.

---

## 4. State Transition Rules

All rules are pure functions in `libs/common/src/game/engine/playerReplayTransitions.ts`. The backend runs them inside its transactions; a local, hotseat or Exploration client runs them on its in-memory `PlayerReplay`.

### A. Capture on a rollback (`undoAction`, `resolveUndoVote`, admin Undo)

Every reversal tells `undoActionsFromGame` what it means for the lists (`ReplayReversal`): a `rollback` with its capture, or a `supersede` (section B). `reverseActions` builds the rollback from a capture kind of `'undo' | 'undoVote' | 'adminUndo'`; an admin Undo is `undoAction` called by a user with `Role.Admin`. Existing lists are always settled by a rollback. New entries are captured only when the route says the title's published UI declares `replay` (`publishedUiSupportsReplay`, the same lookup `calledGames` uses).

**Best effort:** an error while collecting or projecting the undone actions logs a warning and drops the whole capture. It never fails the undo. Capping cannot fail: a list over the byte limit keeps the entries that fit.

1. **Skip** when `game.hotseat` is true or the title's published UI does not declare `replay`. With no holders, that is zero replay work.
2. **Collect** (`undoneReplayEntries`). While `reverseActions` undoes each action it records `machineState` after each `undoProcessedAction`, which is the state before that action. Then, per player:
    - Candidates are the player's `ActionSource.User` actions in the undone window that were **not reapplied**. Reapplied means the id is in the actually reapplied actions, not the candidates, because `reapplyDeclaration` can return nothing.
    - For hidden-information titles each candidate is projected once for its own player (`visibility.action.project(action, { kind: 'player', playerId }, { config })`, which needs no state). A candidate that projects to a redacted action is not captured.
    - **Mode:** `undoVote` is multi-player. `adminUndo` is multi-player when it captured for more than one player. `undo` is single-player.
    - In single-player mode a player captures nothing if any of their own actions in the window was redacted or was an Instructed Action (the rule client-side Redo always had).
3. **Merge** (`mergeReplayOnUndo`), with `firstRemovedIndex = actions[0].index` and `postUndoIndex = updatedState.actionCount`.
    - **A player with nothing captured:** a `redo` survives only if the rollback stayed at or above its anchor (`firstRemovedIndex >= anchorActionIndex`). A `replay` always survives; a rollback below its anchor re-anchors it at `postUndoIndex`. Decided from the holder alone: a queue that only moves is a holder change with no document read, no revision and no update to the player, like a replaced declaration (section B). A Redo ending in front of a queue costs the one point read of any Redo that ends there.
    - **A player with captured entries:**
        - If they hold a Redo it is still standing (the host ends a Redo eagerly), so the capture chains onto it: `chain = [...newlyUndone, ...redo.remaining]`.
        - **Single-player mode:** `redo = { remaining: chain, anchor: postUndoIndex }`. An existing `replay` stays dormant behind it, re-anchored at `postUndoIndex` if the rollback went below its anchor.
        - **Multi-player mode:** `redo` ends and the chain becomes the head of `replay`, anchored at `postUndoIndex`:
            - existing `replay` at or below the rollback (`firstRemovedIndex >= replay.anchorActionIndex`): `[...chain, ...unreachedReplayTail(replay, chain)]`;
            - existing `replay` anchored above the rollback: `[...chain, ...replay.remaining]`;
            - none: `chain`.
    - `unreachedReplayTail` is the rule the client-side queue had: skip the prior entries whose `machineState` the newer entries cover and keep what follows; with no match keep the prior queue only when both continue from the same history (`postUndoIndex === replay.anchorActionIndex`).
    - Every list is capped at `MAX_REPLAY_ENTRIES`, keeping the head, and at `MAX_REPLAY_UNCOMPRESSED_BYTES` when stored.

### B. Declaration replacement (ADR 0008)

`supersedeDeclaration` calls `persistReversal` directly and passes `{ kind: 'supersede', firstRemovedIndex, removedCount }`. Nothing is captured.

Replacement removes the declaration, regenerates every later run, and then appends the replacement at the end of the history as an ordinary action, which is judged like any other batch (section C). `replaceSupersededAction` refuses a declaration that cascaded and refuses unless each regenerated run is identical to the recorded one (`sameRun`), so every index above the declaration moves down by exactly one (`removedCount = window.length - regenerated.length`). For each list of each holder (`remapReplayAnchor`):

- `firstRemovedIndex >= anchorActionIndex`: untouched.
- Otherwise `anchorActionIndex -= removedCount`.

A list never ends here. Anchors live on the holder, so this touches no replay document. It changes nothing a player sees, so the revision is not bumped and nothing is published.

The replacement lands above every anchor, so undoing it later does not end a list that was captured while the replaced declaration stood. A session that keeps its own lists does the same: `replayHistoryChange` (`gameRedo.ts`) tells a replacement from a rollback by the later runs coming back unchanged, and re-anchors instead of ending the lists.

### C. An action batch (`addActionsToGame`)

The submitted action and its cascade are judged once per holder (`replayActionEffect`), from the holder alone:

| Holder state  | The batch                                          | Effect                                       | Document        |
| ------------- | -------------------------------------------------- | -------------------------------------------- | --------------- |
| any           | ends the game                                      | every queue ends                             | blind delete    |
| any           | holder expired                                     | queue ends                                   | blind delete    |
| has `redo`    | reveals information (anyone's batch)               | `redo` ends                                  | none, or delete |
| has `redo`    | has an Instructed Action of this player            | `redo` ends                                  | none, or delete |
| has `redo`    | own action with `{ kind: 'redo' }` naming the head | head consumed, anchor moves to the new count | read and write  |
| has `redo`    | any other own action                               | `redo` promoted into `replay`                | read and write  |
| has `redo`    | another player's User action, not exempt           | `redo` ends                                  | none, or delete |
| only `replay` | own action with `{ kind: 'replayStep' }`           | queue cut past that entry                    | read and write  |
| only `replay` | anything else                                      | nothing                                      | none            |

- "None, or delete": when the holder still has the other list the document is left as it is; when nothing is left it is deleted without a read.
- Another player's batch ends a Redo exactly when `playerUndoRestriction(batch, redoHead, playerId)` reports a restriction, so reveals are checked before the exemptions.
- A `redo` context that does not name the head is a divergent move.
- **Promotion** (`promoteRedo`) is the rule the client-side queue had before it moved here. A Redo of two or more entries becomes the head of the queue, followed by the unreached tail of an existing queue. A Redo of one entry does not start a queue: it is put in front of an existing queue only when both continue from the same history and the queue does not already cover its `machineState`.

With no holders the function is never called.

### D. Dismiss and clear

Both are small game transactions: they read the game document and the caller's replay document, and write both. They lock `GameCacheKeys.game(gameId)` and `GameCacheKeys.revision(gameId)`.

- The caller must be seated in the game and own the holder (`holder.userId`).
- `expectedRevision` is required and must equal the holder's revision. Otherwise nothing changes and the response is `conflict: true` with the current state, so a stale dismiss cannot edit a queue a concurrent undo just rebuilt.
- **`dismiss(actionId, trimBeforeIndex?)`** removes one entry from `replay`, first dropping the entries before `trimBeforeIndex` (`dismissReplayEntry`). An entry of a `redo` can be dismissed too, from the list a title opens on its Redo button: the Redo becomes a queue first, by the rule for a different move (`promoteRedo`) but keeping every one of its entries, and the named entry is removed from that; `trimBeforeIndex` is ignored, since a Redo is listed from its head. A dismissal that names an entry of the queue behind a Redo leaves the Redo alone.
- **`clear`** ends `replay` and keeps a Redo.
- The holder is updated or removed, `replayEpoch` is bumped, and the update is published to the player's `userTopic`.

They are user clicks in the Replay or Redo list, at most a handful per queue. Replaying never calls them.

---

## 5. Transactions, Operations, and Safeguards

### A. Transactions

1. **Point reads only.** Every replay read in `addActionsToGame`, `undoActionsFromGame`, dismiss and clear targets `games/{gameId}/replay/{playerId}` for a player named by a holder or a capture, before any write. Several are batched in one `transaction.getAll`.
2. **Every queue mutation writes the game document**, which every one of these transactions already does or, for dismiss and clear, now does. The canonical ETag (`etag-{gameId}`) is therefore invalidated by every queue change and needs no revision as input. A load that carries a seat's lists mixes that seat into its ETag, so a response cached for one account, or from before the title published a UI with the capability, never validates for another.
3. **Loading a queue outside a transaction.** `getGameForUser` takes the holder from the game it already read and, when the viewer holds a queue, point-reads the replay document. If the document is missing or its stamp is newer than the holder's revision, the two reads straddled a write and both are read again in a read-only transaction.
4. **Lifecycle cleanup:**
    - **Deletion** (`deleteGame`): `recursiveDelete` already covers the subcollection.
    - **Fork** (`gameFork`, `writeFullGameData`): `replayHolders` and `replayEpoch` are never copied.
    - **Seat handover, tournament substitution, account anonymisation:** `userId` is on the holder, so a seat whose user changed is detected from the game document and its queue is removed by the next game write. No hook is needed in the handover paths.

### B. Operations Budget

| Operation                               | No holders     | With holders                                                                                                                                                                                        |
| --------------------------------------- | -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `applyAction`, plain move               | **nothing**    | Nothing for a Replay-only holder, the actor included. A Redo ended by the batch costs at most one blind delete, or one point read and no document write when that holder also keeps a Replay queue. |
| `applyAction`, Redo or Replay step      | not applicable | **+1 point read, +1 write or delete** for the actor.                                                                                                                                                |
| `applyAction`, divergent move with Redo | not applicable | **+1 point read, +1 write or delete** for the actor.                                                                                                                                                |
| `applyAction`, game ends or expiry      | **nothing**    | `+k` blind deletes, no reads.                                                                                                                                                                       |
| `GET /get/:gameId`, 304                 | **nothing**    | **Nothing.**                                                                                                                                                                                        |
| `GET /get/:gameId`, 200                 | **nothing**    | **+1 Firestore point read** when the viewer holds a queue.                                                                                                                                          |
| `checkSync`, checksums match            | **nothing**    | **Nothing.** Revisions are compared only when the game is already loaded.                                                                                                                           |
| `checkSync`, game loaded                | **nothing**    | +1 point read when the caller's revision is behind and they hold a queue (`playerReplay(id, knownRevision)`).                                                                                       |
| `undoAction`                            | **+1 write**   | +1 point read when the player already holds a queue; other holders are decided from the game document.                                                                                              |
| `resolveUndoVote`, `k` players captured | **+k writes**  | One batched read of the captured players' existing documents, `+k` writes, `+k` publishes.                                                                                                          |
| `supersedeDeclaration`                  | **nothing**    | **Nothing** beyond the game document write it already makes.                                                                                                                                        |
| dismiss / clear                         | not applicable | One game transaction: game document and replay document read and written, one publish.                                                                                                              |
| `deleteGame`                            | **nothing**    | Nothing extra; `recursiveDelete` covers the subcollection.                                                                                                                                          |

### C. Safeguards

1. **No full-history loading.** Anchors are on the holder; neither `applyActionToGame` nor `persistReversal` loads action chunks for replay.
2. **No engine on the backend for replay.** Planning, bridging, and autorouting stay on the client.
3. **One projection pass.** Open-information titles (all 18xx) do no projection work.
4. **Bounded storage.** 50 entries, 64 KiB uncompressed, zstd, `recorded` only.

---

## 6. Wire and API Contracts (Additive per ADR 0004)

### HTTP

1. **`GET /api/v1/game/get/:gameId`** (`GameRepresentation`):
    - `hostReplaySupported?: true` — the host keeps this viewer's lists for this game. It is sent only to a user seated in a game that is not hotseat, outside Host View, and only when the title's published UI declares `replay`. A client sends `replayContext` and uses the replay routes only when it sees this, because `actionRequestSchema` has `additionalProperties: false` and an older backend would answer 400.
    - `replayState?: PlayerReplayState` — the viewer's own seat only; absent with an empty queue.
    - `replayRevision?: number` — present whenever `hostReplaySupported` is, with or without a queue.
2. **`POST /game/:titleId/action/:actionType`**: request gains optional `replayContext?: ActionReplayContext`; the result gains optional `replayUpdate?: PlayerReplayUpdate`, present when the caller's queue changed.
3. **`POST /game/:titleId/undo`**: the request takes optional `undoneStepIds: string[]`, planned Actions of the target's Player that leave their plan in the same transaction (section 9), and an optional `asAdmin: true`. An administrator who is seated in the game undoes their own Actions under a Player's restrictions unless they send it, which the client does while they act as an administrator. A UI Artifact or Site Frontend from before the field does not send it, so there an administrator who plays along cannot undo their own Actions beyond a Player's reach until both are republished; another Player's Action they can undo from any version. The result gains optional `replayUpdate?: PlayerReplayUpdate` for the caller's seat.
    - **`POST /game/:titleId/undo/keeping`** is the same Undo with `keptActionIds: string[]`, at most 400 later Actions of the target's Player that stay. The host reapplies them with those of the other Players and puts only what is gone into Redo. An id that is not among the Actions the Undo reaches is ignored: it is a planned Action, or one that another device has undone. The Undo is refused as a whole, with a 400, when a kept Action is the target or another Player's, when one of the Actions to reapply can no longer be played, or when they would end the game.
    - It has a path of its own because an earlier host would ignore the field and undo everything. That host answers 404 and undoes nothing. A session asks for it only when its API says `supportsKeepingOnUndo`.
    - `vote/approve` is unchanged: the vote strip belongs to the Site Frontend, not to a Game Session, so the approver hears of their queue as every other player does, by the `Replay` notification. If that is missed, a `checkSync` that loads the game (their history is behind as well) or the next load brings it; a `checkSync` whose checksums match compares nothing, as the cost table in section 5 has it.
4. **`POST /api/v1/game/checkSync`**: request gains optional `replayRevision?: number`; the result gains optional `replayUpdate?: PlayerReplayUpdate`, returned when the game was loaded to answer and the caller's revision is behind.
5. **New routes** (`apps/backend/src/app/routes/api/game/replay.ts`), for a verified user seated in the game:
    - `POST /api/v1/game/:gameId/replay/dismiss` — body `{ actionId: string, expectedRevision: number, trimBeforeIndex?: number }`
    - `POST /api/v1/game/:gameId/replay/clear` — body `{ expectedRevision: number }`
    - Both answer `{ status: 'ok', payload: { replayUpdate: PlayerReplayUpdate, conflict?: true } }`.
    - The routes for a plan are in section 9.

### Realtime

A new top-level `NotificationCategory.Replay = 'replay'` in `libs/common/src/site/notifications/notification.ts`, with action `ReplayNotificationAction.Update` and data `{ gameId: string, update: PlayerReplayUpdate }`.

- It is **not** a `NotificationCategory.Game` notification: deployed Site Frontends read `notification.data.game.id` from every one of those (`apps/frontend/src/lib/services/followedGames.svelte.ts`).
- A Site Frontend from before this change rejects the unknown category in `NotificationValidator.Check` and drops it with a console error. Capture is gated on the title's `replay` capability, which is published last, so only tabs that were never reloaded can see that.
- It is published **only** to `userTopic(player.userId)`, never to the game topic.

---

## 7. Frontend Integration

1. **`TabletopApi` and `RemoteApiService`** (`libs/frontend-components/src/lib/network/tabletopApi.svelte.ts`): carry the optional `hostReplaySupported`, `replayState`, `replayRevision` through the load as one `hostReplay: HostReplayLoad` (`{ revision, state? }`, present only when the host keeps this viewer's lists), and `replayUpdate` through the action, undo and sync results; accept an optional `replayContext` on `applyAction` and `replayRevision` on `checkSync`; add `editReplay(gameId, expectedRevision, edit)`, which posts a dismiss or a clear (`ReplayEdit`) to its route. `supportsHostReplay` is the flag a Game Session reads to know the Site Frontend it runs under carries all of this, the pattern `supportsHostView` uses.
2. **Site Frontend** (`apps/frontend`): `GameService.loadGame` returns the load as the API gave it, and the game page passes its `HostReplayLoad` to the session constructor as the optional `hostReplay`. `NotificationService` already forwards every valid notification to its listeners, so the `Replay` category needs only the rebuilt schema.
3. **`GameSession`** (`libs/frontend-components/src/lib/model/gameSession.svelte.ts`) reads one `PlayerReplay` per game in both modes, and `redoableAction` / `replayPlan` derive from it. Keeping the lists is the work of its `ReplayLists` (`replayLists.svelte.ts`): which mode a game is in, what the host sent, the edits waiting on the host, and the lists a session keeps for itself. The session tells it what it submits and undoes and reads the lists back.
    - **Host mode** for the session's own game, once a load said `hostReplaySupported` and the API has `supportsHostReplay`. The session changes the lists only by what the host sends: the load, the `replayUpdate` of an action, undo or `checkSync` answer, and `Replay` notifications (`GameNotifications`). Each is taken only if its revision is newer than the one held. `redo()` submits with `{ kind: 'redo' }` naming the head, a Replay step with `{ kind: 'replayStep' }`, and a bridge action as a plain action. Dismiss and clear show at once as pending edits over the host's list and are sent one at a time, each against the revision of the list it was made on: the revision shown when it was pressed, or the one the edit before it left. They fall away when the host answers; a `conflict` answer or an error shows the host's list again and drops the edits queued behind it.
    - **Local mode** for everything else: a local or hotseat game, an Exploration, a hosted game whose title has not declared `replay`, a Site Frontend or backend from before this change, and an Administrator who is not seated. The session captures on its own Undo (`undoneReplayEntries`, `mergeReplayOnUndo`) and brings the lists up to its history each time a state is published: `replayHistoryChange` compares the action ids the lists were last settled against with the history now, and `replayAfterHistoryChange` applies the section 4 rules to the rollback, replaced declaration, or runs it finds. Expiry is not applied; the lists do not outlive the session.
    - **A session that plays every seat** (hotseat, an Exploration, an Administrator acting for the table) is Local mode with one list for all seats. Its Undo captures with `undoneRedoRun`: the undone User Actions of every seat in order, stopping before an Instructed or redacted Action and at a reveal. A run cut short replaces the Redo held from an earlier Undo instead of chaining onto it. `replayAfterHistoryChange` takes the acting player of a run the session submitted from that run's Action, so a different move for any seat promotes the Redo, and ends the Redo on an Instructed Action of any seat it still holds a step for. `planReplay` plays each step as its own seat: `replayQueueOf` names the seats that have recorded a User Action since the queue's anchor, and the first step tried is never one that sits behind a step of another seat that has not (`stepsNotBehindAnotherSeat`). A queue of one seat's steps, which is every queue the host keeps, is unaffected by that rule.
    - A rejected Redo or Replay step leaves the list as it was in both modes, since the host changes nothing on a rejected action.
    - A step is previewed with the player's own view of the game. A step the engine accepts but whose outcome reads values the player cannot see, such as the last sealed plan of a simultaneous round setting off the reveal, is offered as runnable and ends the chain of steps there; the host applies it, as it does for any such submission.
4. **Title UI**: a title whose header offers Redo declares the capability with `gameClientCapabilities({ replay: true })` in `UiDefinition.info.clientCapabilities`: the 26 titles on the shared 18xx header, and `games/dicke-kartoffeln-ui`. `TableHeader`, `ReplayPopover`, and `ReplayModule` keep reading `gameSession.redoableAction` and `gameSession.replayPlan`. Dicke Kartoffeln draws its own Replay button and list (`ReplayList.svelte`) from the same values, and its session's `resolveReplayStep` seals a kept plan with the farmers planning in the current year.

---

## 8. Phases

### Phase 1 — Shared model and rule set (`libs/common`)

- `model/playerReplay.ts`: the section 3 types as TypeBox schemas, and the caps.
- `engine/playerReplayTransitions.ts`: `undoneReplayEntries`, `undoneRedoRun` (the capture of a session that plays every seat, section 7), `mergeReplayOnUndo`, `replayQueueAfterRollback`, `remapReplayAnchor`, `replayActionEffect` and its application, `promoteRedo`, `editReplay` (dismiss and clear), expiry helpers.
- Optional `replayContext` on `actionRequestSchema`, `NotificationCategory.Replay` with its notification schema, `GameClientCapability.Replay`.
- Unit tests: undo, chained undo, redo, divergence; the dormant queue behind a Redo; Undo Vote across A -> B -> C and a second vote above and below a queue's anchor; admin Undo in both modes; reapplied declarations (`firstRemovedIndex` against `postUndoIndex`); declaration replacement; every row of the section 4.C table; expiry; caps.

### Phase 2 — Backend (`libs/backend-services`, `apps/backend`)

- `storedReplay`, the two `StoredGame` fields detached from every `Game` as it is read, `GameDataReader.playerReplay`.
- `undoActionsFromGame`, `addActionsToGame`, dismiss and clear transactions, the load-path read with its straddle check, `writeFullGameData` stripping.
- `GameService`: `ReplayReversal`, best-effort capture with projection, `applyActionToGame`, `getGameForUser`, `checkSync`, `editPlayerReplay`, `Replay` publishes on `userTopic`, `hostReplaySupported`.
- `apps/backend/src/app/routes/api/game/replay.ts`.
- Tests: `replayHolders` / `replayEpoch` never appear on a game the store returns (single and batch finds, the lists of a user's games, `loadGameData`, `updateGame`, the game an action or undo returns); undo, redo and divergence; a three-player Undo Vote, a changed move, then replays by the others; declaration replacement; a seat that changed user; a failing capture never aborting an undo; `checkSync` after a missed notification; a hidden-information title storing projected actions and sending nothing to spectators, other players, or Host View; no replay operation at all without holders or without the title's capability.

### Phase 3 — Frontend (`libs/frontend-components`, `apps/frontend`, title UIs)

- The section 7 plumbing, with local mode on the shared helpers and the duplicate queue rules removed from `gameRedo.ts`.
- Client unit tests: the history comparison and the rules applied to it; host mode against a fake host that keeps lists (redo and replay contexts, lists surviving a reload, revision ordering, conflict reconciliation, `checkSync` recovery, pushed updates); fallback to local mode under a Site Frontend from before this change.
- Multi-account end-to-end run through the `local-hosted-game` skill: three accounts play, an Undo Vote passes, player A changes a move, player B reloads and replays theirs, including an autorouted `RunTrains`.

### Phase 4 — Deployment order (ADR 0004)

Every step is additive, and each is safe to stop after.

1. **Backend.** New optional request and response fields, the two replay routes, the `replay` notification category. Nothing changes for any client until a title's published UI declares `replay`: without it the backend captures nothing and advertises nothing.
2. **Site Frontend.** `TabletopApi` with `supportsHostReplay`, the load pass-through to the session constructor, and the rebuilt notification schema that accepts the `replay` category. A UI Artifact published before this change ignores the extra constructor argument and never sees the new fields used.
3. **Game UI Artifacts, UI-only Publications.** The 26 18xx titles and Dicke Kartoffeln, republished with the shared Game Client from this change and `gameClientCapabilities({ replay: true })`. No Logic Artifact changes. Publishing a title's UI is what turns host-kept lists on for it. Every other title needs no release for this; it carries the new shared session from its next UI release with no change in behaviour, since it draws no Redo.

What a mixed state does:

- **A tab that loaded before step 2 and opens a title published in step 3** runs the new session under an earlier Site Frontend. The session sees no `supportsHostReplay` and keeps its own lists. The host captures for the title anyway, so that tab's notification validator logs and drops `replay` notifications, and the host's lists for that player drift from what they did: a Redo they made locally reaches the host as a plain move and is promoted or ended there. After a reload they may find a Replay queue holding moves they already made again; it can be dismissed, and it expires.
- **A tab still running a title's earlier UI Artifact after step 3** behaves the same way, for the same reason.
- **Rolling back step 3 for a title** (publishing a UI without the capability) stops capture and advertisement for it at once. Lists already stored still end by the rules of section 4, at expiry, or with the game.

### Redo list (follow-up)

Dismissing an entry of a Redo is a rule the backend applies, so the backend is released before any title UI that lists a Redo. A UI Artifact with the list against an earlier backend shows the skip, gets the lists back unchanged, and returns to the full Redo: nothing is lost, and nothing happens. An earlier UI Artifact never sends such a dismissal. The Site Frontend carries no part of it.

### Phase 5 (optional, only if requested) — Undo popover to Undo Vote

- When a player's own undo reach ends before an earlier move, the Undo popover offers "Request Undo Vote…" through the existing `/vote/undo/preview` and `/vote/undo/open` flow.

---

## 9. Planned Actions

A title in which Players act at the same time, yet hold each other up, can let a held-up Player play on: what they do then is their **plan**, a third list beside Redo and Replay. Roads & Boats is the first to do so.

### What a title gives

`GameRuntime.planning` (`GamePlanning`, `libs/common/src/game/definition/gamePlanning.ts`): which Actions can be planned, whether a Player waits for their plan or has the turn back, the position they plan in, which planned Actions the game has overtaken (`isOvertaken`, such as the end of a phase that has ended without them), which arrays in the State mean the same in any order (`unordered`), which Actions finish the turn or a part of it (`finishes`), and the title's own planning Actions. Three more are optional: whether what is left of a plan is for later in the game (`isForLater`), whether its Player wants to be asked before a step is played (`asksFirst`), and what a Player who has planned nothing yet is shown in place of the recorded position (`previewState`), so that they choose from what they can plan with. An Exploration started from that shows the recorded position. A title without `planning` does no extra work on the host or in the client.

- The position to plan in is the recorded one with its Player free to act. A title may also play out in it what the others leave to the game, as Roads & Boats does with the factories they stand at. It exists in memory only.
- `foreseePlan`, `actionTiming`, `planProgress`, `nextPlanMove`, `playPlans` and `startedPlans` (`libs/common/src/game/engine/plannedActions.ts`) are the rules host, client and dev harness share.
- Planning Actions are recorded like any other, so that the other Players are not kept waiting, and they say nothing of what is planned. Each has a `PlanningRole`: the Player's client sends `Starts`, the host makes `GoesOn`, `Ends` and `Fails`.

### Rules

1. An Action that can be played now is played now, also beside a plan, unless it changes what the plan before it comes to. Only one that is held up is planned.
2. Steps are played in order, as ordinary Actions of their Player. The Actions, the State and what is left of the plan are written in one transaction, against the plan's revision, so a step is recorded once, or is taken back, never both.
3. The first step that fails stops the plan and hands the turn back. The steps before it have been played or stand, those behind it wait.
4. A plan can be for later (`isForLater`), as bricks planned while others still build. Until then it is held, whatever becomes of its steps. After that the Player may have asked to be asked first (`asksFirst`): the host then hands the turn back in place of playing the step, with the plan as it stands but without the Actions that finish the turn. Their answer is a change to the plan: with steps that no longer ask it goes on, and what they take back is not played.
5. A plan stands only while `standing` says so, which the State alone decides. An Undo that keeps later Actions leaves the plan when the Action that started it is among them. The planned Actions its Player takes back with it (`undoneStepIds`) leave the plan in the transaction of the Undo, so that none of them is played in between. An Undo Vote that takes back moves of its Player puts those in Replay and leaves the plan. An Undo by somebody else also takes back that a plan failed, if a step is left in it, the next one works again on the result, and its Player has done nothing since the turn came back to them: the plan then waits as before. When a rollback takes back the Action that started it, the plan is over.
6. A plan reaches its own Player only: over `userTopic` and in the answers to their own requests. The host checks that every step is an Action of that Player that the title allows to be planned, and takes at most 54 steps and 32 KB. The client stops at 50 and keeps the other four for the Actions that finish a part of the turn (`finishes`), so that a full plan can still be planned to the end of the turn. Whether a step is any good shows when it is played.
7. Redo and Replay come and go beside a plan and never change it. The host adds no planning Action to either, and a planned Action it plays leaves a Redo of the same group in place, unless that Action finishes the turn or a part of it (`PlansPlayed.midTurnStepIds`).

### When the host plays it

Whenever the Game changes, by an Action, an Undo or a vote, the host works out for each Player who waits whether the next move of their plan can be played now. The answer is stored with the change:

| The next move                   | What is stored and done                                                                            |
| ------------------------------- | -------------------------------------------------------------------------------------------------- |
| becomes possible                | It is due 60 seconds after the change that let it. A task is queued for that time.                 |
| stays possible                  | Nothing. It stays due when it was.                                                                 |
| is held up again, as by an Undo | It is no longer due. The queued task will find nothing to do.                                      |
| becomes possible again          | It is due 60 seconds after that change, with a task of its own.                                    |
| no longer works                 | The same as when it becomes possible, for an Undo may still mend it. Then the turn is handed back. |
| is one to be asked about        | The same.                                                                                          |

What counts is whether the move is possible before and after the whole change. An Undo that keeps the Action which let another Player's plan go on leaves that plan due when it was.

The task (`/tasks/games/playPlans`, `GameService.playDuePlans`) plays every plan that is due, in the order of the table, each as far as it goes, and writes all of it once. A plan that is freed by that is played in the same go. Nothing polls: a plan that waits costs one read of its document whenever the Game changes, one that is for later costs nothing until its time comes, and a Game without plans costs nothing.

- **With the game open** the Player's client asks for the plan to be played as soon as it can go on: `POST /plan/play`. That plays their plan alone. Other Players' plans that it frees get their own 60 seconds.
- **A failure**, or a question, always has 60 seconds of its own, also when it only shows once the steps before it have been played, or when the Player has the game open.
- **An open Undo Vote** stops every plan. When it closes, whatever is due gets 60 seconds again.
- **Reminders** go to the Players at move without those whose plan the host still plays, so nobody is reminded before their plan has been played, and only if there is something left to do.
- **A task that fails** is retried by the queue. The due time stays in the Game, so once the plans have been played a second task finds nothing to do. When a task was never made or got lost, whoever next opens the Game, a minute after the due time or later, has a new one made, once a minute at most, even when the answer is that nothing has changed.

### Storage

- `games/{gameId}/plans/{playerId}`: the plan of one Player, with its `userId` and `revision`. Whoever takes over a seat has no part in the plan made there: it reads as empty to them, and the handover ends it and gives them the turn.
- `waitingPlans` on the game document: the Players who wait, each with `dueAt` and `fails` where they apply. Like the replay metadata it is taken off every document as it is read (`gameHostFields.ts`) and never reaches a client.
- An edit that leaves the next step alone reads and writes the plan's document only, and the cached Game stays as it is. One that changes the next step, be it only whether its Player wants to be asked before it, also reads the Game and its State, since it may change what is due, and writes `waitingPlans` when it does.

### Wire

- `POST /game/:titleId/action/:actionType` takes `plan`, the steps the plan starts with, beside a planning Action whose role is `Starts`.
- `POST /game/:titleId/plan`, body `{ gameId, expectedRevision, steps }`, puts these steps in place of those the host has. A client whose revision is old gets the plan as it stands with `conflict: true`, and makes its change again on that.
- `POST /game/:titleId/plan/play`, body `{ gameId }`. The answer is empty; what was played arrives as for any Action.
- The game load, a sync and the answers to an Action and an Undo carry `plan` for its own Player. Changes made elsewhere arrive as a Replay notification with the action `plan`.

### Client

`OwnPlan` (`libs/frontend-components/src/lib/model/ownPlan.svelte.ts`) holds a Game Context of its own: the recorded history with the planned Actions behind it, as one. The session publishes that as `gameState` and `actions`, so a table shows the Player's turn as played without knowing of plans. `recordedGameState` and `plannedSteps` tell what is only planned. `HostedPlan` keeps the host's copy and the changes under way.

The session asks the host to play the plan when the game changes, when it becomes idle, when a vote closes and when the host answers a change to the plan. The host decides again whether anything is due.

Planning needs the Site Frontend to say `supportsPlanning` and the title to give `planning`. Without either a held-up Action is refused as before, and the title says why. Hotseat, solo and local games, Explorations and the Host View never plan.

**Known limits:**

- Planned Actions the Player took back are kept in the session only, so Redo brings them back until the table is closed or reloaded. What was played and undone is redone after a reload as ever.
- An edit compares only the first step to tell whether the next move has changed. A client leaves out the steps the Game has overtaken, so only one that has yet to hear of that can change the step behind such a first one and leave the due time as it was. The next change of the Game sets it right.
- A Player who has the turn back can be interrupted by a decision that comes first, as by irrigation or a flood in Roads & Boats. Their plan then goes on when they next have the Game open rather than after a minute. They are at move and reminded until then.
- An Undo Vote or an administrator's Undo that goes back past a turn handed back does not bring back the Actions that finish the turn, which the host left out when it asked. The Player finishes it again.

### Deployment

Create the `game-plans` Cloud Tasks queue in `us-central1` before deploying a backend that enqueues it:

```sh
gcloud tasks queues create game-plans --location=us-central1 \
  --max-concurrent-dispatches=10 --max-dispatches-per-second=5 \
  --min-backoff=10s --max-backoff=300s --max-attempts=20
```

Then backend, Site Frontend, and the title's Logic and UI together. A client never sends a plan to a host that would refuse it, since `supportsPlanning` is published after the routes.

The Undo that keeps later Actions is additive, in the same order: the backend with `/undo/keeping`, the Site Frontend, and then the UI of a title that offers it. No other title has to be republished. A UI Artifact of that kind in a tab with an earlier Site Frontend does not offer it. While the Site Frontend asks for it, a backend that goes back to before it answers 404: the player sees an error and nothing is undone.

Once Games hold plans, none of the three may go back to a version without planning: the recorded planning Actions and the State they leave could not be read. Nor may the backend go back below the version that knows `isForLater` and `asksFirst` once a title that gives them is out: it would play the steps without asking, and hand turns back for plans whose time has not come.

A title whose new version plans in a phase that its earlier one did not is a major release: a table opened before it would show the turn and the pieces wrongly.

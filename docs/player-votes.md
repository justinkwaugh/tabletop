# Player Votes

A Player Vote lets the Players of a Hosted Game decide a lifecycle question together (see the [game lifecycle glossary](contexts/game-lifecycle/CONTEXT.md)). Issue #86 records the agreed design. Both kinds are built: the Undo Vote and the Call Request, which a two-Player Game presents as Concede.

## Undo Vote

- A Player in History View, at a position earlier than their own Undo reaches, may ask everyone to go back to it. The vote targets the first Action after that position, which must be a User Action or the start of a turn of Instructed Actions ([ADR 0007](adr/0007-out-of-turn-actions.md)). The Action's id is the target: its index may change while History View or the vote is open, when someone replaces an earlier declaration, and a request whose target is gone is refused.
- Every Player with an account must agree. Any Player may decline, which closes the vote. The Player who asked may withdraw it.
- At most one vote is open. It has no expiry. Play continues while it is open, and the Actions taken meanwhile are undone too when it passes.
- A Player the vote still needs an answer from cannot act until they answer: the backend refuses their Actions (`undoVoteHoldsUp` in `libs/common/src/game/model/playerVote.ts`). An administrator acting for them is not held up. A Call Request holds nobody up. They may still undo their own moves; an Undo that reaches the vote's target closes the vote, unless the Undo puts the target back, in which case the vote follows it to its new index.
- The host tells a held-up Player once per vote, in a modal pointing to the strip, which also says they must answer before they can play again. The modal remembers which votes each account has seen in that browser.
- Outside the game the Site Frontend treats a Game that holds the Player up as waiting on them, as it does their turn: the game card and series lobby show **Answer Request**, the browser tab says so, and the Game counts for the dashboard's turn filter and the next-game link.
- The other Players receive an Attention Notice through web push and Discord.
- Hotseat Games have no votes. Finished Games do, since an Authorized Undo may reopen one, except a finished Tournament Game, which is final: its Players may vote to undo only while it is In Progress, and a vote still open when it ends, by its rules or because the Tournament voids it, closes.
- A passed vote runs the ordinary Undo path with the Player restrictions lifted. The unavailable-history check still applies. Undo restores the random-number position, so replaying draws the same dice and cards.

## Call Request and Concede

- A Joined Player of an In Progress Game asks from the account menu: **Concede…** in a two-Player Game, **Call the game…** otherwise. The menu shows the entry only when the title's loaded UI declares the `calledGames` client capability, the Game is eligible, and, for a call, no other vote is open.
- A call names one winner or no winner. It passes on a strict majority of the Players with an account, the asker included, and fails once that majority is out of reach, a tie included. Each Player answers once; a decline counts against the call but does not end it while a majority is still possible. The asker may withdraw it. If a passed call cannot be recorded, for instance because the Game ended first, the vote closes.
- Concede needs no vote: the other Player is the winner and the Game ends at once.
- On passing, the host appends the reserved `callGame` System Action (ADR 0012). The result is a Win for the declared winner, or Abandoned with none. No final scores are recorded. The Game records the call in `Game.call` (kind `called` or `conceded`, the asker, the declared winner if any, approvals and declines), and the Action carries the same record for history.
- Players cannot undo a Called Game and have no further votes on it; an administrator can undo it, which clears `Game.call`. A fork from before the call starts without it, and without any open vote.
- Hotseat and Tournament Games refuse it, except that a Player may concede a Knockout Game.

The shared rule for what a Player's own Undo reaches lives in `libs/common/src/game/engine/playerUndo.ts`. The host uses it to decide whether a request needs a vote, and the Game Session uses it for the Undo button and for the history position it reports.

## Host and UI Artifact contract

The vote is stored on the Game (`Game.vote`), not in Game State, so no Logic Artifact changes. The Game schema accepts unknown fields, so older UI Artifacts load Games that carry a vote.

The strip is host chrome (`apps/frontend/src/lib/components/PlayerVoteStrip.svelte`). It reads the vote from the Site Frontend's game cache, which game update notifications keep current.

Three optional `GameSessionBridge` members come from the shared Game Client bundled into each UI Artifact (ADR 0004):

- `viewedHistoryPosition`: where History View stands, as the index and the id (`targetActionId`) of the Action in the live game that a request from there goes back to. A declaration replaced since is passed over, and after the last Action viewed it is the one that followed in the live game. No id is reported once the live game no longer holds the Action, or no longer holds what came before it. It also reports the live game's Action count, and whether the position is beyond the Player's own Undo reach. While a replay plays (a title's History tab Replay), it stays on the position the replay returns to, which is none when the replay started in Live View, and says `replaying`. The host then shows only the History View line: no request and no confirm, which returns with the position when the replay ends. The host uses its stand-in position only when the member is missing, never when it reports none.
- `showHistoryBeforeAction(actionIndex, actionId?)`: moves History View to the position just before an Action, found by its id; an Artifact built before the id was passed goes by the index.
- `showLiveGame()`: leaves History View. The host calls it for the Player who asked once their vote passes and the Undo has reached the client.

The host supplies one optional member the other way: `BridgedContext.gameService.playerVote`, the Game's open vote from the Site Frontend's game cache. The Game Session reads it to refuse a held-up Player's Action before it is applied or sent, with a toast pointing to the strip. A Site Frontend built before it supplies no such member, and the Game Session then leaves the refusal to the backend. A UI Artifact built before it shows the backend's refusal as a failed Action and resyncs, so release the Site Frontend, then the backend, then a UI-only Publication of each title.

A UI Artifact gains the bridge members only through a new UI-only Publication. Until a title is republished, the host offers the request at every History View position, and the server answers "you can undo this yourself" where Undo already reaches. The host also hides View that point, and the Player who asked stays in History View after the vote passes.

A UI Artifact built before `targetActionId` reports none, and the host then sends the index, which the backend still accepts for a preview. The Site Frontend previews by id, which an older backend refuses, so release the backend, then the Site Frontend, then a UI-only Publication of each title.

The replay rule needs both sides, and the Site Frontend goes first. A UI Artifact built before it reports each replay frame, so the request still comes and goes during a replay. A Site Frontend built before it substitutes a stand-in position whenever none is reported, so with a new UI Artifact a replay from Live View would offer the request on every frame, and it ignores `replaying`, so a replay from History View keeps offering the request. Release the Site Frontend, then a UI-only Publication of each title with a History tab Replay (Bus, Magna Grecia, MarraCash, Reef Encounter, Urbino). Someone without a seat is reported no position and cannot vote, so the host shows them History View with its stand-in.

## Called games and UI Artifacts

`callGame` runs in each UI Artifact's embedded engine, so a title can be called only after a UI-only Publication that includes it. Publish it as a UI major: a client that still has the older Artifact loaded reloads on its next request to the game, so it does not have to present a call it cannot read. Such an Artifact declares `clientCapabilities: ['calledGames']` in `UiDefinition.info`; the build copies it into the Artifact's `catalog.json`, and the backend refuses a call while the current Publication's catalog entry lacks it. The Site Frontend reads the same field from the loaded `UiDefinition` to show the menu entry. Napoleon's Triumph was the first title to opt in; every other title now does. A title adopting calls also shows the ending and the call's history entry, through `GameSession.gameCall` and the shared `CalledGameEnding` and `CalledGameDescription`; a title whose logic ties a result to its own end state, as the 18xx family does, needs a Logic release as well, so every 18xx title is published with its Logic Artifact.

The shared Game Client exposes `gameCall` on the Game Session. It comes from `currentAction`, the Action behind the displayed state: the transition presenter publishes the visible context's actions together with that state. Synchronization, Undo, History View and Explorations therefore show the ending that belongs to the state on screen; the client does not read `Game.call`. Title end panels show the shared `CalledGameEnding` in place of their scoring, and history shows a `callGame` Action with `CalledGameDescription`. The harness Scenarios menu can copy the open game ended by a call to check a title's ending.

## Stalled Games

Once nobody has moved in a Stalled Game (see the glossary) for 30 days, the host ends it with the same `callGame` System Action, carrying the call `{ kind: 'stalled' }`: no asker, no ballot, Abandoned with no winner. `libs/common/src/game/model/gameStall.ts` holds the thresholds and which Games may stall; the dashboard card colours a Game from the same rules. `StalledGames` (`libs/backend-services/src/games/stalledGames.ts`) runs it: a daily Cloud Scheduler job posts `/tasks/games/sweepStalled`, which reads every started Game, picks those due to end and queues `/tasks/games/endStalled` for each on the `maintenance` queue; that task checks again inside the transaction, so a move that lands first keeps the Game going. Players get the usual game-end email.

A stalled ending is part of `calledGames`: a title's Stalled Games end only once its current Publication's catalog entry declares that capability. Until then the sweep logs them as waiting and the dashboard shows them as stalled. The stalled kind is newer than the capability, so an Artifact built before it declares `calledGames` but rejects a stalled call: Napoleon's Triumph UI 5.0.0 is the only one, and must be republished before the first sweep. Site Frontend builds older than this change reject a Game carrying a stalled call too, so release the Site Frontend before the backend.

`Game.call` and the call vote are new shapes on the Game. Site Frontend builds older than this change reject a Game that carries a call vote, so release the Site Frontend before the backend accepts calls.

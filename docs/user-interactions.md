## User Interaction Patterns

This document defines shared patterns for multi-step local selection, the contextual `Undo` control and `Redo`.

## Staged Selection Model

Build every action that takes more than one client-side step from staged selection: UI-only progress held locally until the action is committed.

Each local selection step must be one of:

- `manual`: explicitly selected by the user
- `auto`: transient system selection (for example, only one valid option)

Committed actions are not local staged selections and must stay in game action history.

## Undo

A Game UI's reversal controls sit at the right end of the turn header (see [game UI layout](game-ui-layout.md)): [`Restart turn`](#restart-turn), then the `Undo` button, then [`Redo`](#redo). Only [Undo for one piece](#undo-for-one-piece) has its place beside the piece.

**Every new game draws Undo and Redo, with the Redo and Replay list**: opened by holding `Redo` or pressing `Replay`, it describes each step. It also declares the `replay` client capability, so the host keeps its players' lists. A game of one Action per turn needs the list too: an undo vote puts each player's undone Actions into their Replay queue, not their Redo, and the list is the only way to play them again.

A game in which one turn can hold several of a player's Actions also has:

- `Restart turn`;
- the Undo list, opened by holding `Undo`, to undo through an earlier Action at once.

Build them from the shared pieces the sections below name, and give them the game's own look. An older title gains them when its header is next reworked.

Undo is contextual:

1. When a manual staged selection exists, Undo pops the highest manual stage and every stage after it. No game action is undone.
2. Otherwise Undo undoes the Undo Candidate (`undoableAction`) through `GameSession.undoCommittedAction()`.

Auto selections never absorb a press: when only auto selections remain, Undo goes straight to action undo.

A press records at most one Action. A UI never submits a chain of Actions for one choice: a step that follows from the player's choice with nothing left to decide is a System Action the game logic takes in that Action's cascade, so one Undo reverses the whole choice.

Pressing Undo repeatedly therefore walks back through the staged selection one manual step at a time, then through committed actions. Players reverse every step through Undo, so no panel renders a `Back` or step-cancel button of its own. [Undo for one piece](#undo-for-one-piece) is no such button: it takes back what is recorded or planned, never a step of a selection. A toggle is a selection, not a reversal control: choosing a selected piece or target again may deselect it.

A free-form draft is the exception to one step per press: a decision the player shapes by trying things, such as drawing train routes, is a single manual stage that each press replaces, so one Undo drops the whole draft rather than replaying every adjustment. Its panel may offer a reset to the suggested starting point, such as Auto returning to the best run found, which drops the stage the same way; it chooses where to start, not which step to cancel.

The base `GameSession` implements this contract for every staged selection registered with it, so a title registers its selections and does not override `undo()`:

```ts
constructor(options: SessionOptions) {
    super(options)
    this.localSelections.register(
        undoableStagedSelection(
            PlanStageOrder,
            () => this.planSelection,
            (selection) => (this.planSelection = selection)
        )
    )
}
```

`undo()` pops the first registered selection that has a manual stage, and only when none has does it call `undoCommittedAction()` to undo the Undo Candidate. Selections are tried in the order they were registered; register one with `'first'` to put it ahead of the rest. Popping a selection is local, so it does not wait for a pending submission or animation; only History View blocks it. A title with work to do before an action is undone, such as closing a menu, overrides `undoCommittedAction()`.

Undoing an Action the player built through stages may put them back on the last stage before it, so one Undo takes back one step rather than the whole choice. The title records the Action in `willUndo(action)` and, when the undone state is presented (`beforeNewState` with kind `'undo'`, its incoming state at that Action's index, not viewed as another seat), sets the stage again as a manual one; the next Undo pops it. Keep the record until a state other than an Undo's is presented: a hosted Undo presents twice, and a local one presents after `undoCommittedAction()` returns. `games/dvonn-ui` re-stages a moved stack; `games/wabash-cannonball-ui` re-stages the Decision whose Action was undone, so Undo after choosing a railroad returns to Choose a railroad to build.

A press of Undo does something when `hasLocalSelection` (a registered selection has a manual stage) or `undoableAction` is set. A header without Redo shows the button only then. A header with [Redo](#redo) keeps the button in place, disabled, while Redo is available.

When no local selection is open and more than one committed Action is undoable (`undoableTargets`, newest-first, capped at 10), a long press, right-click, or `ArrowDown` on the `Undo` button opens the Undo list, so the player can undo directly through an earlier Action in one request without a separate confirmation dialog (selecting a specific listed Action with its range count is the explicit confirmation). A header opens the list through `createUndoListTrigger` from `@tabletop/frontend-components`, which gives it its Undo button's handlers and closes the list when the targets change. Every header draws the list with `UndoList` from the same package, giving it a `step` snippet for each Action's text and, if it wishes, its own heading and hint wording; the 18xx `UndoPopover` and `games/great-zimbabwe-ui` both do.

### Restart turn

A title whose turns span several Actions offers `Restart turn` just before Undo, which undoes the player's whole turn at once. It is still one press, one request: `undoCommittedAction(target)` undoes the turn's first User Action and everything after it, under the same rules as Undo.

Show it only when it would undo more than Undo does, and hide it when the turn's start is past what the player may undo or another player acted during the turn; it never restarts part of a turn. A press always opens a confirmation naming the turn and how many actions it undoes: [Redo](#redo) brings them back one press at a time, or through a step of its list, and only until the player acts. A pending staged selection is dropped with the turn.

The 18xx family offers it in the shared turn header for operating and stock turns. `libs/18xx-ui/src/lib/session/turnRestart.ts` reads the turn from Action history, walking back from the Undo Candidate to the Action that opened it. An operating turn resumed after an interrupting stock round is not restarted, since other players may have acted inside it. A finished turn can still be restarted while Undo reaches its last action, before the next player acts.

### Undo for one piece

Where a player's pieces act apart from each other, a title can also offer to undo what one of them did, whatever the others have done since: `undoCommittedAction(target, kept)` undoes the player's Actions from `target` on and leaves those in `kept`, planned ones too, in one request. The host undoes all of them and plays the kept ones again, with those of the other players, so the result is always one the player could have reached by Undo and by making the same choices again. When one of them can no longer be played, the host refuses and nothing is undone. Redo brings back only what is gone.

- Offer it with the piece itself, while it is chosen, never in the header, whose `Undo` stays as it is. The piece stays chosen, back where it was.
- It is one press without a confirmation, as Redo brings it back. What else has to go back, since it built on what the piece did, is named on the button and marked before the press.
- Work out `kept` by playing the kept Actions again in the client, from the published `gameState` and `actions`. When what another player did would no longer be possible, show a notice in place of the button that says who and why.
- Offer it only while `canKeepOnUndo` is set: a Site Frontend from before it cannot ask the host to keep anything.

`games/roads-and-boats-ui` offers it for each transporter (`transporterUndo.ts`, `TakeBack.svelte`).

### Redo

After a player's own Undo, `Redo` submits the Action it took back again: `GameSession.redo()` applies `redoableAction` as a new Action with a new id, through the same path as any other Action. Legality, the undo-vote hold, reminders and the Action's cascade are those of an ordinary submission, and Redo never does anything the player could not do by making the same choice again.

The undone Actions are kept in two lists, a linear Redo and a Replay queue, by one rule set (`libs/common/src/game/engine/playerReplayTransitions.ts`). Who keeps them depends on the game ([host-side Redo and Replay](host-side-replay.md)):

- **The host**, for a seated player of a hosted game whose title declares the `replay` client capability. The lists are stored with the game, so they outlast a reload and follow the player to another device, and a passed undo vote or an Administrator's Undo fills them for every player it rolled back. The session changes them only by what the host sends.
- **The session**, in memory only, for a local or hotseat game, an Exploration, and a hosted game whose title has not declared the capability. A reload has nothing to redo. A session that plays every seat (hotseat, an Exploration, an Administrator acting for the table whose lists the host does not keep) keeps one list for all of them, by these additions to the rules below:
    - An Undo through several players' Actions leaves every undone move to redo in the order it was played, since one seat's moves alone would not replay with the others' missing between them. The run stops where a Redo would end anyway: before an Instructed Action or an Action the viewer sees redacted, and at an Action that reveals information. A run that stops short does not chain onto a Redo held from an earlier Undo, whose Actions no longer follow it.
    - Any Action the session submits is the list's own move, whichever seat it is for: a different move for any seat turns a Redo of several Actions into the Replay queue. An Instructed Action for a seat the Redo still holds a step of ends the Redo, as the player's own does.
    - In the Replay queue each step is tried as its own seat's move. An earlier step is stepped over when it is the same seat's, or when its seat has played something else since the queue was left. Another seat's step whose turn has not come is still to be played, and nothing behind it is played first: after the first step is skipped, the rest wait until that seat has moved.
    - The lists are offered only while the session can act for every seat they hold.

Each press redoes one Action, in the order the Actions were made, so Redo after several Undo presses or after Restart turn walks forward one Action per press. Only the player's own User Actions are remembered (those of every seat, in a session that plays them all): the Undo's System Actions come back in the cascade, Actions the host reapplied itself (another player's Action in the same simultaneous group, a standing declaration) were never lost, and an undone instructed turn leaves nothing to redo, since Resume plays its instruction again.

Redo is offered while nothing recorded since the Undo would have blocked that Undo, by the table in [ADR 0014](adr/0014-actions-relate-by-one-table.md):

- It survives another player's Action in the same simultaneous group as the Action to redo, and another player's standing Out-of-Turn declaration, including one that replaces a declaration recorded before the Undo.
- It ends with any other User Action of another player (a sequenced Out-of-Turn Action, a declaration that has acted), with an Action that reveals information, with the player's own Instructed Action, and when the game ends, a called game included.
- It ends when the player commits any Action that is not a Redo, an Out-of-Turn declaration included. A Redo of several Actions then becomes the Replay queue. A [planned Action](#planned-actions) that the host plays does not count, unless it finishes the turn or a part of it.
- It survives another player's Undo of an Action in that same group, or of a declaration that only stands.
- It ends when anything else in the history the Undo left is undone by someone else, as by a passed undo vote. A further Undo of the player's own chains onto it instead.

Redo ends for good: it stays gone even if the Action that ended it is undone. A title neither opts in to these rules nor clears anything.

Each game keeps its own Redo. It is unavailable in History View and returns with the live game; an Exploration has its own, and playing in one leaves the live game's untouched. An Administrator in the Host View has none.

A staged selection does not end Redo, and popping a stage is not redoable. A redone Action publishes a new Game State like any other Action of the player's own, so it clears the selections the title does not keep. A redone Action in a changed position can be rejected like any other; what was left to redo stays as it was.

Draw Redo directly after Undo, and keep both in place: while either is available both are drawn, the unavailable one disabled. A second Undo press that arrives after the last Action was undone then lands on a disabled Undo, never on Redo. Disable Redo while the session is `busy`, in History View, and when `redoableAction` is unset.

When a player undoes more than one Action and then takes a different Action instead of redoing, linear Redo ends as usual, while the undone Actions are held in a Replay queue anchored to the position Undo left. An undo vote, and an Administrator's Undo across several players, put each rolled-back player's Actions straight into their queue. The session evaluates the queue from the first step accepted in the current position (matching its recorded `machineState` and passing `GameEngine.accepts()` / `GameEngine.execute()`) and exposes the resulting `replayPlan`: a leading chain of runnable steps followed by any blocked or pending steps. A step the engine accepts but the player's view cannot work out, because its outcome reads hidden values, is runnable and ends the chain.

A Redo of several Actions can also be listed without playing anything else first, for the player who wants all but one of them back: they sold three companies' shares and bought one, and only the first sale was a mistake. A header that lists Replay steps opens the same list from `Redo` while the session has a `redoPlan` (a long press, right-click or ArrowDown; a plain press still redoes one Action). The shared 18xx header, Dicke Kartoffeln's and The Great Zimbabwe's all do, through `createReplayListTrigger`, which gives a header its one Redo/Replay button. `redoPlan` lists the Redo's recorded Actions as they are: nothing has changed since they were played, so none is simulated or re-solved, and choosing a step redoes through it exactly as that many presses of Redo would, leaving the rest to redo. Removing a step is a change of plan like a different move: the Redo becomes a Replay queue without that step (`dismissReplayEntry`), and each step left is then tried against the position as it now is. As on a different move, a queue that was already waiting behind the Redo keeps only the entries the Redo's Actions do not reach.

A title with human-readable Action descriptions turns the Redo button into `Replay` while `replayPlan` is present (enabled when at least one step is runnable, disabled while none is runnable yet). Pressing `Replay` opens a popover listing the steps; choosing a runnable step replays the runnable prefix through that step in sequence, stopping if any step is rejected or is interrupted. Any step can be dismissed, or the whole queue cleared. Undoing the diverging Action back to the anchor restores linear `Redo` for that Action while keeping the replay queue intact if the player then tries another move.

The queue outlasts other players' Actions, reveals, the player's own different moves and their own Instructed Actions, which is what lets several players replay their turns after a vote; a step the new position no longer accepts shows as blocked. It ends when its last step is replayed or dismissed, on Clear, and when the game ends. A further rollback never ends it: when one player undoes further back after a vote, or a second vote does, every queue stays and is tried again from the new position. An instruction playing one of the player's turns ends their Redo but leaves the queue, so an auto pass or auto run does not cost them the moves queued for later turns. A host-kept list also expires 200 Actions or 30 days after it last changed.

A title's UI Artifact carries the shared session it was published with, so a title offers Redo once its header draws the button and its UI is republished. A title that draws Redo declares the capability with `gameClientCapabilities({ replay: true })`, which is what has the host keep its players' lists.

A title outside the 18xx family draws the list with `ReplayList` from `@tabletop/frontend-components` (it and `UndoList` are one panel, `HeaderStepList`): the header gives it the plan, the button it opens under, and a `step` snippet for each step's text, and may give its own heading and dismiss wording. `RestartTurnConfirm` from the same package is the question a Restart turn button asks before it undoes a whole turn; the title words the question and decides what a turn is. Both take their look from the `--header-popover-*` custom properties (border, surface, text, dim, accent, rule, hover, heading and button type, and the solid confirm button), set on the component or on anything around it, and fall back to a plain paper panel. The 18xx header keeps its own richer Redo and Replay list (`ReplayPopover`), wraps `RestartTurnConfirm` with its company wording, and sets the properties for both shared panels in `headerPopoverTheme.css`.

### Planned Actions

Where a title lets a held-up Player [play on](host-side-replay.md#9-planned-actions), what they plan counts as done in everything above. `actions` holds it behind the recorded history, and Undo, its list and Restart turn take it back like any other Action:

- Undo takes back planned Actions first, by when they were planned and not by where they stand in the plan, and then recorded ones. After a reload only the order of the plan is known. An Undo of a recorded Action takes the whole plan along, since the plan built on it; only [Undo for one piece](#undo-for-one-piece) says which planned Actions stay. When nothing recorded lies between the start of a plan and its first Action, taking that Action back ends the plan.
- An Action the plan can no longer play stays among `undoableTargets`, with those behind it.
- Redo brings planned Actions back one by one, each to where it stood, after those the lists hold. They are kept in the session only, so a reload loses them; the lists of what was played outlast it as always. They never join the Replay queue. One that does not reach the host, or is not possible for now, stays to be redone.
- The Player's next Action joins the plan when others hold it up, or when it builds on something planned; otherwise it is played at once. After a planned Action that failed it takes the failed one's place, and the rest of the plan is tried after it. An Action that ends a phase must not, since what was planned for that phase would come too late: the title holds it back until the Player has dealt with the failed one. A title may leave out more than the failed one, as Roads & Boats does at the wonder, where a new brick or Done takes the place of every brick that can no longer be paid for.
- A Player who is asked before their plan is played has the turn with the plan still in it. Undo and Redo change the plan then, and nothing is played until they say so.
- `dropPlannedStep` leaves one Action out and keeps those behind it. It is an answer to a failure, not a way to undo.

The table shows what is only planned, and whom it waits for; `isPlanned(action)` and `plannedSteps` say which it is.

### Lifetime

The session clears every registered selection when it publishes a new Game State, before `beforeNewState` runs. A title whose selections outlive some transitions overrides `keepsLocalSelections(transition)`, which returns `false` by default. A simultaneous-play title keeps a player's draft when another player's Action arrives or the state is reconciled:

```ts
protected override keepsLocalSelections(transition: PresentedTransition): boolean {
    return transition.kind === 'other-action' || transition.kind === 'reconciliation'
}
```

A selection that belongs to one decision, such as one round's plan, also stores the key of that decision and reads as empty under any other key, so a kept selection can never be submitted elsewhere.

## Shared API (`frontend-components`)

The shared helpers live in `libs/frontend-components/src/lib/model/stagedSelection.ts` and are exported from `@tabletop/frontend-components`. Use them instead of ad hoc draft flags. `setStagedSelectionValue` clears every later stage; `popHighestManualStagedSelection` backs Undo. Stage/order mismatches throw (fail fast) rather than silently no-op. `undoableStagedSelection` wraps a selection as the `LocalSelection` the session's `localSelections` registers.

### Stacked stages

Some decisions are not a fixed sequence of steps: a player marks any of several targets, in any order, as often as they like, and Undo takes back the latest press. Hold such a decision in a stacked stage. `pushStagedSelectionValue` sets a stage as one manual press, clearing every later stage as setting does, and remembers the value it replaced: popping the stage restores that value instead of clearing the stage. Pushing a list with one more entry each press therefore lets Undo take back one entry at a time, and clears the stage with the first. Setting the stage with `setStagedSelectionValue` replaces it with no history, so one Undo then clears it.

What the entries add up to is the title's rule, not the helper's: the title folds the list into its Action, for example counting presses on a target or keeping the latest entry for each target. A later stage holds a follow-up to the next entry. In `games/dicke-kartoffeln-ui` the stage order is `edits`, then `seedField`: choosing a field to sow opens a picker beside it (`seedField`), so Undo closes the picker first, and choosing a seed pushes onto `edits`, which clears `seedField` and closes the picker.

A stage the player cannot see would make Undo look dead, so a title closes such a stage when its element leaves the screen. Dicke Kartoffeln closes the seed picker when the farmer looks away from their own farm. A kept selection must also stay in view: Dicke Kartoffeln derives its table view from the round alone, so another farmer sealing leaves the farmer's farm and open picker where they are.

## Integration Pattern

Game UIs should wrap the generic helpers in a domain-specific module, as `games/marracash-ui/src/lib/model/stagedSelection.ts` and `games/dicke-kartoffeln-ui/src/lib/model/draft.ts` do. Marracash and most older titles predate the registry and still override `undo()`; register instead, as Dicke Kartoffeln does, when touching them.

Goals:

- single source of truth for stage order
- clear domain-level method names
- no repeated stage literals in session code

Suggested shape:

1. Define `ValueByStage` map type.
2. Define `STAGE_ORDER` tuple from those keys.
3. Add a compile-time coverage assertion so keys cannot drift from stage order.
4. Expose domain helpers like `setXSelection` and `setYSelection`.
5. Register the selection with the session's `localSelections`, which supplies Undo and `hasLocalSelection`.

## Effect Safety

Auto-selection effects must be:

- stage-gated (run only in the owning stage)
- cardinality-gated (run only when valid choices are exactly one)
- idempotent (repeat runs produce the same state)

Do not use effect suppression flags to force undo behavior. Use source-tagged staged selection (`manual` vs `auto`) and deterministic selection state checks.

## Minimum Test Coverage

For each staged selection flow:

1. setting a stage clears downstream stages
2. Undo with a manual selection pops the highest manual stage and undoes no action
3. Undo with only auto selection proceeds to action undo
4. invalid stage/order mismatch throws
5. domain wrapper behavior for reselecting earlier stages

For each stacked stage, also:

6. Undo pops the latest press and keeps the earlier ones
7. pushing clears every later stage, and Undo pops an open later stage before any press
8. the selection is kept or cleared on each transition kind as the title's `keepsLocalSelections` says

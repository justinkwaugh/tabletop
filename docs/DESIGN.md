# Game Implementation Design

This document is the architectural map for implementing a new game title or making a structural change to an existing one. It records stable boundaries, runtime invariants, and where agents should read next. The current TypeScript interfaces are the source of truth for exact shapes.

## Route the work

- Always follow [the repository coding policy](agent-coding-policy.md).
- Read the [game-runtime domain context](../libs/common/CONTEXT.md) and [game-client domain context](../libs/frontend-components/CONTEXT.md), including any ADRs they route to.
- For a structural change to an existing game, inspect the current canonical interfaces and trace the affected behavior through that game. The new-game completion checklist is not relevant unless the change alters game registration or package boundaries.
- For a new game, use a maintained sibling game for package configuration and integration conventions, while treating the canonical interfaces as authoritative.
- For a Hosted Game that must conceal game information from clients, read the implemented [hidden-information contract](hidden-information.md) and [per-title adoption catalog](hidden-information-game-catalog.md).
- For a new game, first agree what it includes: the edition, expansions, modules, variants and player counts. Name anything you would leave out and get the user's answer before building.
- For a new game's UI, read the [game UI layout](game-ui-layout.md): what every table shares, and what to design for this game. Before showing it, walk the [first-pass list](game-ui-first-pass.md).
- For UI-only work, also read [user interaction semantics](user-interactions.md), the game’s visual contract when present, and the [game UI animation skill](../.agents/skills/game-ui-animation/SKILL.md) when animation is involved.

## Canonical interfaces

Read these before changing their corresponding contracts:

- [Game definition](../libs/common/src/game/definition/gameDefinition.ts): logic-package registration and runtime composition.
- [Competition capability](tournament-game-capabilities.md): assigned starting positions, authoritative outcomes, title adoption and Publication compatibility.
- [Game action](../libs/common/src/game/engine/gameAction.ts): action identity, source, metadata, and hydrated behavior.
- [Machine state handler](../libs/common/src/game/engine/machineStateHandler.ts): action availability, state entry, and transitions.
- [Machine context](../libs/common/src/game/engine/machineContext.ts): deterministic creation and scheduling of system actions.
- [Game state](../libs/common/src/game/model/gameState.ts): serialized and hydrated state contracts.
- [Game UI definition](../libs/frontend-components/src/lib/definition/gameUiDefinition.ts): client registration, session, and UI runtime composition.

The domain-context documents own terminology and invariants. These interfaces own the required implementation shapes.

## Package boundary

`games/<slug>` contains deterministic game logic shared by the backend and frontend. It must not depend on the DOM or frontend packages. Its serialized state and actions must remain JSON-compatible.

`games/<slug>-ui` contains the Svelte Game Client: presentation, the game session, and local Action Draft state. It may depend on the logic package. UI components call session methods to initiate actions rather than constructing or applying actions directly.

Mechanisms that are genuinely shared across games belong in `@tabletop/common` or another shared package. Follow the coding policy before adding a game-local substitute for an existing shared concept or extracting a new abstraction.

## Runtime composition

The logic package exports a `GameDefinition`:

- `info` provides the stable game id, metadata, and an optional configurator.
- `runtime` provides the initializer, hydrator, player-color mapping, canonical state validator, API action schemas, machine-state handlers, an optional state logger, optional exploration state preparation, and optional [planning](#planning-ahead).

In `info.metadata`, `bggId` identifies the implemented title/edition on BoardGameGeek when it has one unambiguous entry. `hasScores` declares whether the game has numeric scores: set it to `false` for win/loss-only games even when `runtime.scoring` produces synthetic 1/0 values. Both fields are optional for compatibility with older Catalog Entries. Declare `tags` from `TitleTag`, one or more of the kinds of game the title is (`general` when none fits); Discord lobby channels list games by them ([runbook](runbooks/discord-lobby-posts.md)), and the backend reads them from the Logic Artifact, so a title adopts a changed tag with a Logic release. Updated metadata reaches the Site Frontend through each title's UI definition and catalog in its UI Artifact, so titles need UI-only Publication to adopt it.

BG Stats exports use these fields and the Hosted Game's stored `finalScores`; called games retain their declared winners without exporting intermediate scores. Hotseat games are excluded from BG Stats export. Older entries still support win/loss export without scores or a BGG ID. Every export sends `noPoints`, `highestWins`, `winner` and `startPlayer`, which BG Stats for Android requires; `startPlayer` is always false because Hosted Games don't record a reliable start player. Duration is omitted because elapsed hosted time includes gaps between turns. Every export names `BoardTogether` as its `location`. An export with scores also sends each player's `rank`: declared winners are first and the rest follow by score, sharing a rank when tied because stored scores don't record tiebreaks. The [BG Stats import contract](https://www.bgstatsapp.com/support/push-plays-to-bg-stats-from-other-apps-or-websites/) defines the external payload.

A title may add `runtime.progression`, whose `progress(state)` returns its [Game Progress](game-progress.md): a rough `fraction` of the game played, a short `label` in the title's own terms (`Round 3 of 8`, `Phase 5 · Bank $3,420`) and `final` once the game's end has begun. The host calls it with host state when a game starts and after every Action and Undo, and stores the result on the Game record that game cards, Tournament tables and League progress read. It must report only public information. If it throws or returns an invalid report, the host logs the error and leaves progress unset; the move still succeeds. Adopting it needs only a logic release. 18xx titles get it from `createEighteenXXRuntime`.

The UI package exports a `GameUiDefinition`. Its info adds the thumbnail, and its lazy runtime provides the Game UI component, session class, colorizer, optional player-color palette, and the complete game runtime.

Every action type that may cross the serialized boundary must be registered in the API action schema and hydrator. Every machine-state value must have a handler.

### Planning ahead

A title whose Players act at the same time but hold each other up may add `runtime.planning` ([`GamePlanning`](../libs/common/src/game/definition/gamePlanning.ts)), which lets a held-up Player play on. The host keeps what they plan and plays it once the position allows it; [planned Actions](host-side-replay.md#9-planned-actions) specifies the rules, the timing and the client. The title provides:

- which Actions can be planned, and a position to plan in: the recorded one with its Player free to act, and with what the others leave to the game played out if the title wants that. It must be worked out from the State alone, on the host as in the client, and is never stored.
- which planned Actions the position has overtaken, so that they are passed over (`isOvertaken`), and which arrays in its State come to the same in any order (`unordered`), so that an Action played before a plan is known to come to the same as one played after it.
- which Actions finish the turn or a part of it, for which a full plan still has room (`finishes`).
- where it needs them, whether what is left of a plan is for later in the game (`isForLater`) and whether its Player wants to be asked before a step is played (`asksFirst`).
- its own planning Actions, one for each `PlanningRole`, and whether a Player waits for their plan, which the State records. They are Player Actions, belong to the simultaneous group where the Player acts in one, and reveal nothing of the plan. The host makes and submits all but the one that starts a plan.
- a refusal in its rules for every Action that is held up. An Action that others could still make invalid, but that the rules accept, is played at once.

The shared session shows its Player the game with the plan played, so a table needs no code for planned pieces to stand where they will. What it says of them comes from `plannedSteps`, `isPlanned()` and `recordedGameState`.

When the Game has changed and comes to rest, the session of a Player with a plan asks the host to play it. That is no gameplay committed by a reactive loop: the request names no Action, the session makes it where it settles a transition, and the host alone works out from the recorded State what is played.

## Configuration at runtime

A title with configuration compatibility rules defines a pure, idempotent `GameConfigurator<CanonicalConfig>.normalizeConfig`. Its input is stored `GameConfig`, including legacy keys; its output is the current title configuration. Shared `normalizeGameConfig` removes null-valued entries before invoking the hook, consistently across forms, summaries, and execution. Invalid stored values must be rejected rather than silently converted to defaults.

Register the configurator once in `info.configurator`, then construct the definition with `defineGame({ info, runtime })`. This installs normalization for both engine execution and direct runtime capabilities together. The runtime configuration capability is created by this helper; assigning a configurator directly cannot enable only part of the contract. Info remains independently exportable for lazy UI loading. Older artifacts without this capability retain their existing behavior without loader changes.

The engine normalizes a copy of incoming Game configuration before initialization, Action availability, and rule execution. User and generated System Actions, all State Handler callbacks, unpatched replay, and Exploration execution receive this configuration through `MachineContext.gameConfig`. Patch-only History Navigation and Undo do not execute rules and need no configuration conversion. `defineGame` also normalizes direct initializer calls, projected Exploration population, and configuration supplied to state projection, execution guards, and Action projection. Missing visibility configuration stays missing so the projector can reject it.

An option, or a single choice of a list option, that is only for some Player counts names them in `playerCounts`; without it, it is for every count. Keep the count out of names and descriptions, because the forms say it. `tableOptions` in `@tabletop/common` applies the rule for the create form and the Tournament and League forms: with several counts selected, an option is offered when some count uses it and a choice only when every count can play it, and whatever is not offered is stored at its default. The default choice of a list must therefore suit every count. The server refuses to create, edit, or start early a Game set to a choice that does not suit it. A title still handles any count and configuration it can be given, since Games created before a count was named are started as they are.

A choice of a list option can also act on the title's other options, by their ids. The Yes/No options in `requires` are on and locked with it, those in `suggests` start on and the host may switch them off, and those in `excludes` mean nothing with it and are hidden. When the choice goes, so does what it switched on. The forms keep only what the host picked and take the rest from `tableOptions`; `hostPicks` turns a stored configuration back into picks. A title that uses `requires` also switches those options on in its `normalizeConfig`, so a Game plays with them whatever was stored. The forms read the options from the title's UI and the server checks a Game against those of its Logic, so release both when they change.

A title can show what a choice looks like, such as a map, by naming a picture for it in `choicePictures` of its UI definition's `info`, by option id and choice value. The create form and the Tournament and League forms show the picture of the current choice, and open game cards, invitations, and Tournament and League pages show that of the Game's choice. For a choice that makes something new for each Game, give an example with `examplePlayers`, the player count it was made for; the forms say it is an example, and nothing shows it for an existing Game. The pictures are part of the catalog entry, so list them one by one and keep them small (those of Roads & Boats are 25 to 70 KB); a browser loads only those it shows. Roads & Boats draws its own with `games/roads-and-boats-ui/scripts/draw-maps.mjs`.

Client `GameContext` normalizes configuration on construction and Game updates, including contexts created for History Navigation and Exploration. Session code can read current keys directly. Normalization does not mutate the supplied Game or rewrite saved State and Action history. Titles without a normalization hook retain their existing configuration behavior. Game implementations consume normalized values; compatibility conversion belongs only in the title's configurator.

## Deterministic execution

Given the same initial configuration, state, and ordered processed actions, the runtime must produce the same game state and the same cascade of system actions. Random game-rule values and domain-object identifiers that affect Game State must come from a persisted state PRNG. System Action identities use the public PRNG from system version 2 onward; its durable cursor preserves generation across flattened replay and undo. System version 3 adds a separate protected stream for secret game randomness; follow the [hidden-information contract](hidden-information.md) and explicitly register visibility before relying on concealed delivery.

For each processed action, the engine:

1. Hydrates and validates the action against the active player and current machine-state handler.
2. Applies the action to game state.
3. Asks the current handler for the next machine state.
4. Records the action and changes the machine state.
5. Enters the resulting state, even when the handler returned the same state.
6. Dehydrates the resulting state and records the undo patch for that processed action.
7. Repeats the same loop for any pending system actions.

A standing declaration a Player may make outside their turn is an Out-of-Turn Action: its schema requires the literal `outOfTurn: true`, the engine skips the active-player check for it, and its handler alone validates it. See [ADR 0007](adr/0007-out-of-turn-actions.md). An out-of-turn Action with immediate consequences that other Players' Actions depend on also requires `sequenced: true`; [ADR 0009](adr/0009-sequenced-out-of-turn-actions.md) defines how it is indexed and undone. Automatic rule consequences are first-class System Actions created or scheduled through `MachineContext`. A Svelte effect or other reactive UI loop must never commit gameplay. Gameplay-relevant mutation belongs inside runtime processing so history, undo, replay, and remote clients observe the same sequence.

The Game Engine interface distinguishes Action lifecycle and state completeness. `executeAction` sanitizes and processes one Unprocessed Action together with its complete generated System Action cascade. `applyProcessedAction` advances through exactly one authoritative Processed Action: it applies an Action-carried `forwardPatch` when present and otherwise replays that record without recursively processing generated children. `undoProcessedAction` performs Action Reversal from the record's `undoPatch`. Authoritative execution, Hotseat Play, and hypothetical Exploration use `executeCanonicalAction`, which checks complete input and every completed transition against the canonical validator. Projected Optimistic Application and replay checks retain `executeAction`; authoritative delivery and History Navigation use the Processed Action operations. An absent Perspective does not prove completeness: projected Processed Action replay also runs without one.

## Schemas and hydration

TypeBox schemas define the serialized contract. Keep them JSON-compatible, derive TypeScript types with `Type.Static`, and compile validators where runtime validation is required.

Hidden-information delivery requires explicit `runtime.visibility` registration for both state and Actions. Shared-field annotations and `getProtectedPrng()` do not automatically enable projection. A title relying on secret randomness must register visibility and verify its permitted output; this is an authoring obligation, not an automatic runtime rejection of unregistered titles. Titles without hidden information need no registration. New system-version-3 creation is independent of visibility, and existing v2 games retain their historical public behavior. See the [hidden-information contract](hidden-information.md#explicit-participation).

Canonical validation belongs at complete-state operations: completed initialization, canonical execution, canonical Undo targets, real Fork sources and reconstructed targets, completed Exploration population, current canonical loads, and canonical writes including administrative state replacement. Load and normalize or migrate current stored state before checking it. Historical snapshots need not satisfy the current schema; incompatible historical operations fail independently of forward play.

Current title runtimes expose their existing compiled canonical validator through `canonicalStateValidator`. The property remains optional for independently published older runtimes, whose existing hydrators supply validation. A runtime adopting projection-compatible hydration must supply its strict canonical validator. Shared constructors, generic patch application, and History Navigation must continue to accept their appropriate projected or historical representation. Canonical schema validity does not establish that hypothetical secrets match the real game, nor replace rule legality or authorization checks.

For hidden information, keep the canonical schema strict and derive the projected schema with `Visibility.createProjectionSchema(CanonicalSchema)`. Compile that derived schema once and use it in the hydrated constructor for both canonical and projected input. Use its static type as the runtime's state type and its schema as the `Hydratable` base argument. Name these representations distinctly: `SolGameState` is canonical data, `SolProjectedState` is the projected schema and data type accepted by hydration, and `HydratedSolGameState` is the class with rule methods. Keep the canonical schema's compiled validator on `runtime.canonicalStateValidator`. Constructors need no visibility mode or validator selection.

Hydrated fields must describe the derived representation: omitted protected fields are optional, while replacement redactions may require unions. Instantiate optional nested children only when present; preserve omissions exactly instead of assigning `undefined` or inventing hidden values. Rule methods may assert that a required known child exists. Hypothetical hidden values belong in Exploration population, which must produce complete canonical state using only the supplied projection and public constraints.

Use `Visibility.Policy.Owner` for a field whose immediate containing object has a public, stable `playerId`, such as `players[].hand`. It exposes the entire hand to that player and permits guarded rule methods to use it for legal Action discovery and optimistic play. It does not search ancestors for an owner. `Policy.Actor` continues to use the root Action's `playerId`. Arbitrary custom policies remain unavailable during projected execution; a hidden read still triggers authoritative fallback. Annotating a field does not make hidden data available for local legality checks.

The [private-hand conformance fixture](../libs/common/src/game/visibility/tests/privateHandGame.ts) demonstrates required nested hands, an omitted scalar, a redacted draw bag, known-hand methods, and constrained Exploration population. Its Common, backend representation, and Chromium GameSession tests cover the supported flow. Fresh Fish and Sol also use derived projected schemas while retaining their canonical schemas.

Raw state and action types are data. Hydrated classes add behavior. Declare hydrated fields explicitly and hydrate nested values deliberately; do not rely on incidental object assignment to preserve class behavior.

Game state contains facts needed to replay and continue the game. Local selection, drafts, hover state, and presentation-only state belong in the Game Client. Follow the coding policy for shared types, type reuse, and casts.

## Actions

An action type defines:

- Stable action identity and a serialized schema.
- Hydrated behavior for validation and application.
- A type guard for narrowing when the runtime or UI needs one.
- Immutable input describing the player or system decision.
- Optional engine-produced metadata describing the result. `metadata` is reserved for Processed Action output; player-supplied input uses domain-specific fields.

An Action's input and `metadata` are its history record. History, logging, and UI describe what an Action did, including any value from before it, from that record alone; when a description needs a fact, the handler records it in `metadata`. To show the table as it stood at an earlier Action, use History Navigation. Read-only historical views can use Common’s `RecordedHistory` to select past state values or obtain an after-Action snapshot without moving the live history cursor. Its selectors cannot mutate the working state; returned values are detached, and unavailable reversal data bounds the readable history. `undoPatch` and `forwardPatch` belong to the engine and the shared Game Client for Action Reversal, Processed Action application, and History Navigation, so game and family-library code never reads them: their paths and operations are whatever the engine's state diff emits and change with it, and projection rewrites them per Perspective.

Validation protects the action invariant. The current machine-state handler and shared rule helpers determine when the action is available. User versus System identifies the action’s origin; player attribution is independent of that origin. Set information-reveal and simultaneous-group semantics when the rules require them.

The platform decides from an Action's marks what it may be undone past, whether it survives another Player's Undo, and whether it is taken when others acted at the same moment ([ADR 0014](adr/0014-actions-relate-by-one-table.md)). A title gives its Actions the right marks and writes no such rule itself:

| The Action                                                            | Mark                                           | Without it                                                                 |
| --------------------------------------------------------------------- | ---------------------------------------------- | -------------------------------------------------------------------------- |
| A move several Players make at once, whose order nobody cares about   | the same `simultaneousGroupId` for all of them | it blocks the others' Undo, and may be refused when two arrive together    |
| A standing instruction that does nothing until the machine acts on it | `outOfTurn: true`                              | a waiting Player cannot make it, and it blocks the others' Undo            |
| A move outside the Player's turn that takes effect at once            | `outOfTurn: true` and `sequenced: true`        | an Undo by somebody else plays it again on a position its Player never saw |
| A move that shows hidden information                                  | `revealsInfo: true`                            | it can be undone after it was seen                                         |
| A move the machine plays on a Player's instruction                    | `instructedBy`                                 | its Player cannot take back the turn that was played for them              |

One group covers moves that stay independent of each other. Give a later round, or a phase whose moves build on the last, a group of its own.

Name the group in the rules, as `runtime.simultaneousGroupId(state, action)`, worked out from what every Player can see. The shared session then marks each Action a Player submits, so the table cannot leave it out, and the engine refuses one marked for another group, such as a bid for the round before. Löwenherz's duels are an example. The marking is part of each UI Artifact, so a title gains it by publishing its UI again, and until both tables have it two Actions sent together can still collide. A title whose published tables already mark their Actions must name the same groups, or the engine refuses them. Where the rules name no group, a table marks its Actions itself, as older titles do.

Register every serialized action with both the API schema and hydrator.

## Machine states and handlers

Machine states should name precise phases or steps in the rules. Each state has one handler responsible for:

- Determining whether an action is valid in that state.
- Reporting the valid actions available to a player.
- Establishing entry invariants and scheduling automatic consequences.
- Choosing the next state after an action, including intentionally remaining in the same state.

Terminal states expose no further actions. Handlers orchestrate the state machine; reusable calculations and domain behavior belong on the state model or in focused game-model modules rather than accumulating in handlers.

## Game state and reusable mechanisms

`GameState` contains the complete replay-relevant model. `PlayerState` contains player-specific game facts. Initialization, dehydration, and hydration must round-trip without losing behavior or changing serialized meaning.

### State shape

Stored games keep their State, so its shape outlives the code that introduced it and changing it costs a migration. State holds the facts play produces:

- **Rule data lives in code.** Fixed definitions the rules supply, such as charts, card and tile definitions, map geometry, costs, and schedules, are code constants keyed by stable ID. State holds only what play changes: where a card is, who owns a tile, which space a marker occupies. A setup outcome is a fact, such as a shuffled deck's order or a randomly chosen board. A State object carrying a definition's printed fields holds rule data: an 18xx stock market's spaces belong to the title's chart, and State keeps only the marker stacks on them.
- **Game objects are referenced by stable ID.** A relationship from one part of State to another, or from an Action to State, names the object's stable ID: a card, tile, company, or space, never its array index, list position, or copied fields. [Player relationships](#player-relationships) apply the same rule to Players.
- **State is the current position.** What an Action did belongs in its input and `metadata` ([Actions](#actions)), and earlier positions come from History Navigation or `RecordedHistory`. A growing record of past values is history. State may keep a latest value for display, such as an 18xx company's `lastRunRevenue`, and the least past fact a rule still consults, such as which players have passed this round, dropped once no rule needs it. The shared turn, round, and phase managers' `series` are an exception: they record action-index boundaries for history grouping, except a turn series started to keep only the latest turns ([Turns, rounds, and phases](#turns-rounds-and-phases)).

Three cases pass these rules:

- **A record's own kind.** A field naming what kind of object a record is, such as an 18xx company's `kind` (private, minor or major), says which of the record's other fields apply, so it stays even where the kind is printed.
- **A field stored games still hold.** When a released title stops writing a field, its schema keeps the field optional, typed `never` so no code reads it, until the stored games that hold it have finished. Old States and their undo patches then load without a migration.
- **A recorded decision.** A shape that a family's State-shape note records as decided or deferred, with its reason, is reported as a recommendation until that note is revisited. For 18xx the note is `research/18xx/state-shape-backlog.md`.

### Player relationships

Every Game State or Action relationship to a Player must use that Player's stable ID. Name the field for the relationship it represents, such as `playerId`, `actingPlayerId`, or `winnerPlayerId`. Do not identify or resolve a Player through color, display name, seat, turn-order position, array index, or another Player attribute.

A game may store color when color is itself a rule-relevant fact, but color is not Player Identity. Changing preferred colors, color-blind presentation, or another visual treatment must not change player attribution, game rules, scoring, action availability, replay, or undo.

### Turns, rounds, and phases

Manage turns and turn order with the shared turn manager (`HydratedTurnManager`). Start and end turns, advance to the next player, and change the order (reversal, a new first player) through it rather than tracking an active player, seat index, or order array elsewhere in Game State.

The turn manager's series keeps every turn unless the game starts it with `seriesKeeps: 'latest'`. It then forgets every finished turn but each Player's latest, and still answers the current turn, the last player and when a Player last had a turn; the Game State stops growing with every turn. Choose it only for a title that reads nothing older from the series, set it in the initializer, and never change it for a game in progress: History Navigation replays recorded Actions with the current logic, and their undo patches address the series by position. A released title takes it with a Logic major, because older Logic drops the field it does not know.

A round manager (`HydratedRoundManager`) and phase manager (`HydratedPhaseManager`) can track rounds and phases. Neither is required, but their series record action-index boundaries that the history panel can use for grouping and navigation, so adopt them when the game's rules have rounds or phases that players would navigate by.

Before implementing a game-model mechanism, search `libs/common/src/game/components` and existing games for the same concept. Prefer extending an established mechanism when the semantics match. Keep game-specific rule differences local when they do not justify changing a shared contract.

“Game-model component” in this document means a reusable logic mechanism, not a Svelte component.

## Game UI

The game session owns action construction and application. Svelte components render state, collect input, and call session methods. Lay out the table following the [game UI layout](game-ui-layout.md). For multi-step local selection, follow [the staged selection and Undo semantics](user-interactions.md).

A game UI with cross-layer visual effects, interaction precedence, or shared transient visual state must maintain a contract using the [UI interaction visual-contract guide](ui-interaction-visual-contract.md). Animation must follow the [game UI animation skill](../.agents/skills/game-ui-animation/SKILL.md), including its rules for coordinated timelines, history navigation, and the narrow `animate:flip` exception.

UI code may stage, preview, or preselect a choice. Only explicit user input or a runtime System Action commits gameplay.

## Workflow for structural changes

Trace the affected contract end to end:

1. Serialized schema and raw type.
2. Hydrated class and nested hydration.
3. Initializer, hydrator, and definition registration. A title whose play carries into a next game follows [Game continuation](game-continuation.md).
4. Action/API contract and metadata.
5. Machine-state availability, entry, and transition behavior.
6. Session methods and UI consumers.
7. History, undo, replay, and deterministic system-action behavior.

Update every affected integration point and its tests. Track unresolved rule ambiguity in the repository issue or specification; encode resolved behavior in tests and durable domain documentation.

## Verification

Verify the parts affected by the change:

- Every machine state is mapped to a handler.
- Every serialized action is present in the API schema and hydrator.
- Initialization, dehydration, and hydration preserve the game model.
- New or changed State follows the [State shape](#state-shape) rules.
- Player relationships remain correct when player attributes or presentation colors change.
- Actions validate, apply, and emit metadata correctly.
- State entry, transitions, and system-action cascades follow the rules.
- Seeded behavior is deterministic.
- UI drafts, Undo, and history navigation have coverage when applicable.
- Relevant package tests, checks, and builds pass. Inspect current package scripts rather than relying on commands copied into documentation.

## New game completion

A new game is structurally complete when:

- Logic and UI responsibilities follow the package boundary.
- Both definitions provide every required runtime dependency.
- All states and serialized actions are registered.
- Rule ambiguities are tracked and resolved behavior is covered by tests.
- The turn header has the [reversal controls](user-interactions.md#undo) the game's turns call for: Undo and Redo with the Replay list always, and Restart turn with the Undo list when a turn can hold several Actions.
- The UI has been walked through the [first-pass list](game-ui-first-pass.md).
- The table's columns [page on phones](game-ui-layout.md#columns-on-a-phone).
- UI behavior that meets the visual-contract trigger has a maintained contract.
- Relevant package verification passes.

## Maintaining this document

Keep this document limited to stable invariants, architectural decisions, and canonical pointers. Do not add copied code examples, file inventories, scaffolding instructions, implementation plans, or work logs. Update it when an architectural contract or routing destination changes.

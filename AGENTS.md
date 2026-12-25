# Repository Agent Guidance

Before changing code, follow `docs/agent-coding-policy.md` for repository-wide coding, game-session action flow, transient UI state, visual-contract, and debugging rules.

## Agent skills

### Issue tracker

Issues and specs are tracked in this repository's GitHub Issues. See `docs/agents/issue-tracker.md`.

### Triage labels

Use the default five-role triage label vocabulary. See `docs/agents/triage-labels.md`.

### Domain docs

Use the multi-context domain-doc layout. See `docs/agents/domain.md`.

### Game UI host contract

Before changing Site Frontend ↔ Game UI communication or shared Game Client behavior bundled into a UI Artifact—including `GameSession`, its host dependencies, `TabletopApi` results consumed by a Game Session, `BridgedContext`, or `GameSessionBridge`—read `docs/adr/0004-game-ui-host-bridge-contract.md` and `docs/contexts/game-distribution/CONTEXT.md`. Verify mixed-artifact compatibility and identify which UI Artifacts must be republished to adopt the change.

### Game implementation

For new games or structural changes to game actions, state handlers, game state, or game components, read `docs/DESIGN.md`.

### 18xx design

Before designing or changing any 18xx model, Action, state/handler, logical or visual component, or other reusable functionality, follow `docs/agents/18xx-design.md`. Consider the functionality across all researched titles; TOP and Shikoku 1889 are the first implementation consumers.

### Card-games design

Before designing or changing anything in the card-games family libraries, or a card game's use of them, follow `docs/agents/card-games-design.md`. Consider the functionality across all titles in `research/card-games/family-catalog.md`; Königrufen and Doppelkopf are the first implementation consumers.

### Staged interactions

For multi-step action selection, auto-selection, or `Undo` behavior, when building a turn header, and before adding any `Back` control, read `docs/user-interactions.md`.

### Harness scenarios

To add a prepared position to a game's dev harness Scenarios menu, use `.agents/skills/add-harness-scenario/SKILL.md`.

### Game UI layout

When building or reworking a game UI's table layout, turn header, action area, board interaction, board scaling, small-screen behavior, player panels, or history panel, read `docs/game-ui-layout.md`.

### Game UI first pass

Before showing the user a new or reworked game UI, walk `docs/game-ui-first-pass.md`.

### Local infrastructure

The Firestore emulator and Redis run as the `firebase` and `cache` Docker Compose services, reachable from the devcontainer at `firebase:8080` and `cache:6379`. Emulator-backed specs run only when their hosts are set:

`FIRESTORE_EMULATOR_HOST=firebase:8080 CACHE_TEST_REDIS_HOST=cache pnpm exec vitest run <path>`

For end-to-end verification through the hosted site, use `.agents/skills/local-hosted-game/SKILL.md`.

The devcontainer is on the user's Tailscale network as `tabletop`. Bind dev servers to `0.0.0.0` (e.g. `vite --host`) and report URLs as `http://tabletop:<port>`, not `localhost`.

`/tmp` is wiped when the devcontainer is rebuilt. Put scratch work that may be needed again (scripts, generators, extracted data, screenshots shown to the user) in `/workspace/tmp/<topic>/`, which is on the host mount and gitignored. Only throwaway output, such as logs for the current command, belongs in `/tmp`.

### Releasing

To release, deploy, or publish a game or the site frontend, or to check what is serving, use `.agents/skills/release/SKILL.md`.

### Production investigation

For read-only production evidence (logs, Cloud Tasks queues, Firestore records, serving revisions), use `.agents/skills/prod-investigation/SKILL.md`.

### Bug reports

To read, answer, fix or close player bug reports from the Discord forum, use `.agents/skills/bug-reports/SKILL.md`.

### Phone rendering

Before drawing a game UI's effects (filters, masks, fades), textures, animation, board layers, touch or wheel listeners, or SVG text and images, or when a phone reloads, stutters, or misdraws a game, read `docs/phone-rendering.md`.

### Animation

For game UI animation design, implementation, debugging, or review, use `.agents/skills/game-ui-animation/SKILL.md`.

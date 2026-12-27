# Context Map

Implementation contradictions, defects, deferred decisions, and disproved concerns are tracked separately in the [Domain Reconciliation Record](./docs/domain-reconciliation.md).

## Confirmed contexts

- [Game Runtime](./libs/common/CONTEXT.md): initializes and deterministically executes the finite state machine representing a Game Title’s rules
- [18xx Game Family](./libs/18xx/CONTEXT.md): shared company, ownership, railway map, and tile vocabulary across 18xx titles
- [Card Game Family](./libs/card-games/CONTEXT.md): shared card, zone, visibility, trick, climbing, deal, and match vocabulary across card-game titles
- [Game Client](./libs/frontend-components/CONTEXT.md): maintains responsive client interaction, Game Contexts, Action drafting, history, exploration, presentation, and reconciliation
- [Game Lifecycle](./docs/contexts/game-lifecycle/CONTEXT.md): governs Game Instances, participation, lifecycle, canonical Action history, synchronization, Fork, Undo, deletion, and a User's stats over Finished games
- [Identity and Access](./docs/contexts/identity-and-access/CONTEXT.md): governs User Accounts, authentication methods, sessions, Account status, and administrative role assignment
- [Game Conversations](./docs/contexts/game-conversations/CONTEXT.md): governs public per-Game Message history, authorship, Read Positions, moderation, and reconciliation
- [Notification Delivery](./docs/contexts/notification-delivery/CONTEXT.md): governs ephemeral Realtime Updates, Attention Notices, Audiences, Topics, authorization, and best-effort transport
- [Game Distribution](./docs/contexts/game-distribution/CONTEXT.md): governs Game Title discovery, versioned Logic and UI Artifacts, Publication, configuration capability, and compatibility

## Deferred contexts

- **Individual Game Titles**: title-specific contexts are deferred

## Planned contexts

- [Competitions](./docs/contexts/competitions/CONTEXT.md): governs site-organized Tournaments, registration, scheduled Tables, standings, advancement, and League Seasons; implementation is planned

Delivery is tracked in the [tournaments and leagues roadmap](https://github.com/justinkwaugh/tabletop/issues/57).

## Relationships

- **Game Distribution → Game Lifecycle**: supplies the Game Title and runtime associated with a Game Instance
- **Game Distribution → Game Runtime**: supplies the versioned Game Runtime for a Game Title
- **Game Distribution → Game Client**: supplies the title-specific client module
- **Game Distribution → Notification Delivery**: supplies Game Title presentation metadata used to render Attention Notices
- **Game Lifecycle → Game Runtime**: initializes Game State, executes accepted Actions, and performs Action Reversal
- **Game Client → Game Runtime**: executes Actions, reproduces System Action cascades, and performs Action Reversal
- **Game Lifecycle → Game Client**: supplies canonical Hosted Game Actions, synchronization, and authoritative Undo decisions
- **Identity and Access → Game Lifecycle**: supplies Users and administrative authority for ownership and participation
- **Identity and Access → Game Client**: associates the current User with an Acting Player
- **Identity and Access → Game Distribution**: assigns Beta Catalog Visibility Grants used for catalog discovery
- **Identity and Access → Notification Delivery**: supplies Active Account identity and status for User and Global Audience authorization
- **Game Lifecycle → Notification Delivery**: supplies Game Instance Audience eligibility and requests Realtime Updates and Attention Notices
- **Game Conversations → Game Client**: supplies public Game Conversation history, Read Positions, and revisions that the Game Client presents
- **Game Lifecycle → Game Conversations**: supplies Hosted Game lifecycle, visibility, ownership, and Player facts
- **Game Conversations → Notification Delivery**: requests best-effort transport of Conversation Message Realtime Updates
- **Notification Delivery → Game Client**: delivers Realtime Updates, Attention Notices, and Discontinuities consumed for presentation and reconciliation

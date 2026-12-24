# Game Conversations

Game Conversations owns the public Message history, per-Account Read Positions, and per-Account Unread Conversation sets associated with Hosted, networked Game Instances. Notification Delivery transports updates, while Game Client owns composition and presentation.

## Conversation

**Game Conversation**:
The Conversation associated one-to-one with a Hosted Game Instance. Local Hotseat Games have no Game Conversation.
_Avoid_: Chat, generic Conversation

**Conversation Audience**:
Every Active User Account permitted to access the associated Game, including direct-link viewers of Invite-Only Games. Audience membership does not make the Conversation anonymously readable or independently discoverable.

**Conversation Message**:
An immutable, nonempty content item appended to a Game Conversation. It has a client-assigned unique ID, a server-assigned accepted timestamp, and at most 500 user-perceived Unicode characters.
_Avoid_: Chat message

**Player Message**:
A Conversation Message sent by a Joined Player while the Game is In Progress or Finished. The Player is its visible author, while the submitting User Account is retained as private audit attribution.

**Administrative Message**:
A Conversation Message sent by an Administrator in Admin Mode. It carries no Player and is presented with a distinct administrative attribution instead of a Player identity, so the Administrator cannot impersonate a Player or owner. It advances no Read Position for the Administrator.

**Conversation History**:
The canonical Message collection ordered by accepted timestamp, with persisted append order breaking ties. It remains readable after the Game finishes, is removed with permanent Game deletion, and is not copied into a Fork.

**Conversation Full**:
The condition in which Conversation History contains 2,000 Messages and accepts no further Messages. Existing history remains readable.

**Message Redaction**:
An auditable administrative replacement of visible Message content that preserves Message identity, author, timestamp, and position. Authors cannot edit or delete sent Messages.

**Content Report**:
A signed-in Account's report of a Conversation Message, a Username or a Game name it has seen in a Game, with a reason and optional details. It is emailed to the site's moderation address and not stored; the reported Account is never told who reported it. An Administrator acts on it by Message Redaction or by renaming the Game or Account.
_Avoid_: Flag, complaint

## Reading

**Read Position**:
The furthest canonical Message read by one User Account in one Game Conversation, anchored by that Message’s ID. It advances only forward through existing Conversation History and is shared across the Account’s devices. Only a Joined Player’s Account holds a Read Position; Audience members who are not Players read the Conversation without one and never advance it.
_Avoid_: Bookmark, read timestamp

**Unread Message**:
A Conversation Message occurring after a User Account’s Read Position. Inside an open Game, Game Client derives unread state from Conversation History and Read Position without storing a separate unread counter, and derives none for an Account without a Read Position.

**Unread Conversation Index**:
A per-Account set of Hosted Games in which the Account is a Joined Player and has at least one Unread Message, keyed by Game with the latest unread Message timestamp rather than a numeric message count. It allows the site navigation and dashboard to indicate unread Games and surface finished Games with unread Messages without loading every Conversation History. It is updated when a Player Message or Administrative Message is appended (skipping the sender's Account and Deleted Accounts), cleared for a Game once the Account's Read Position catches up to that Game's latest unread timestamp, and pruned on seat handover, permanent Game deletion, and Account deletion.

## Consistency

**Conversation Revision**:
An opaque value identifying the canonical content of a Game Conversation. It changes after append or redaction and allows clients to detect when reconciliation is required.
_Avoid_: Checksum

**Conversation Reconciliation**:
Replacement or completion of client Conversation state from canonical Conversation History after initial load, reconnect, delivery discontinuity, or Conversation Revision mismatch.

## Shared variations (proposed)

Proposed in [Variations and Conditional Moves](../../variations-and-conditional-moves.md); not yet built.

**Shared Variation**:
A Variation Tree attached to a Conversation Message as Actions anchored to one position in the Game's Canonical Action History, without Game State. It is stale once Undo removes that position.

# How Actions relate to each other is one table

Undo, Redo, a late Action, an Undo Vote and the development harness all ask the same question: does this Action depend on that one? Each used to answer it with its own test of `simultaneousGroupId`, `outOfTurn`, `sequenced` and `instructedBy`, and the answers differed. A move was refused because another Player had set an Autopass at the same moment, though Undo passes an Autopass freely; a Redo survived another Player's move but not the Undo of that same move.

`actionRelations.ts` in `libs/common` now gives every Action in a history exactly one relation to a Player's own Action, and one table says what each relation means for each feature. No other code combines those fields to decide whether Actions depend on each other. A new feature adds a column, and a new kind of Action a row.

| The other Action                                                    | A late Action lands past it      | It blocks Undo | After that Undo it is | An older Redo |
| ------------------------------------------------------------------- | -------------------------------- | -------------- | --------------------- | ------------- |
| **Stands**: a declaration that has not acted                        | yes                              | no             | played again          | stands        |
| **Beside**: another Player's move of the same group                 | yes                              | no             | played again          | stands        |
| **Own beside**: the Player's own other move of that group           | yes, unless a Result passed too  | no             | undone too            | moves on      |
| **Planned**: one of those that the host plays out of a plan         | yes                              | no             | undone too            | stands        |
| **Own**: any other move of the Player's                             | no: the proof never passes it    | no             | undone too            | moves on      |
| **After**: any other Player's move, a sequenced one included        | if the order makes no difference | yes            | –                     | ends          |
| **Instructed**: a move the rules played on the Player's instruction | if the order makes no difference | no             | worked out again      | ends          |
| **Others' instructed**: the same on another Player's instruction    | if the order makes no difference | no             | worked out again      | stands        |
| **Result**: any other System Action, part of the Action before it   | yes                              | no             | worked out again      | stands        |

An Action that reveals information, or a called game, bars a Player's Undo and ends a Redo whatever its relation. "Moves on" means the Player has taken the step themselves, or that what is left becomes their Replay. A Player can keep later Actions of their own through an Undo, as plans do.

A planned move was chosen before, so it is no choice against the Redo. Only the host that is recording it can tell it from Own beside, which it is from then on, and one that finishes the turn or a part of it is Own beside from the start, for what was undone belongs before that.

## A late Action

An Action is late when others were recorded after the position it was chosen on. The host (`lateAction.ts`) decides in this order:

1. A declaration is recorded; it stands whatever was done since.
2. An Action whose Seen Position has been undone is refused, and so is one outside a group from a client that has more Actions than the host.
3. An Action that only passes Actions it lands past, in the same Machine State, is recorded if the rules still allow it. The Machine State matters because the same move can mean something else in the next phase. A phase can also start over as itself, such as the next round of simultaneous choices, so once the Player has made a move of the group since and the rules have gone on, the Action no longer lands.
4. Any other Action is recorded if a Commutation Proof succeeds. A Sequenced Out-of-Turn Action on either side always takes this step ([ADR 0009](0009-sequenced-out-of-turn-actions.md)).
5. The rest are refused as raced, and the client says that another Player acted first.

The Game Runtime itself records an Action only at the current Action count. Where a late one goes is the host's decision alone.

## Considered Options

- **Refusing every late Action.** Simple, but in simultaneous play it discards decisions nobody else's move had touched. In Roads & Boats bot games with four Players, where every move was made to cross another, more than nine in ten of the moves refused this way would have been legal.
- **Proving every late Action.** A proof replays both orders. For moves of one group the rules already say the order is nobody's concern, and a proof refuses some of those because of consequences, such as the System Action a round's last move brings, that belong to whoever comes last.
- **Letting each Game Title decide.** The title already does, through the marks on its Actions. Code of its own would bring back the differences this table removes.

## Consequences

- A title that leaves out a mark gets the row its Action falls in: without a group a simultaneous move is After, so it blocks the others' Undo and needs a proof when it is late.
- An Undo by another Player of the same group leaves a Player's Redo in place, at the new end of the history.
- The host decides, so published UI Artifacts gain this without being republished.

# Bridges of Shangri-La UI interaction visual contract

## Visual intents

- **Choosing an action.** The action panel offers Install, Recruit and Migrate; an action with no legal target is faded. Choosing one fills its button blue and shows its targets on the board; choosing another replaces it, and choosing it again drops it. When only one action is open, as in deployment and for a turn's second student, it is active without being chosen and the buttons are not shown.
- **Masters and students.** A student's face carries a painted ring inside its edge, cream on most colours and dark on light ones, and stands on its master with a strip of the master's face showing in its shadow. The ring means a student everywhere a token is drawn.
- **Choosing a slot.** Every empty legal slot (Install) is ringed in the player's own colour, and every master that can take a student (Recruit) is ringed yellow, so a target is not taken for a student. Hovering with a mouse, or focusing, previews the token there. A click, tap, Enter or Space places it.
- **Choosing a village on a small touch board.** When slots are drawn too small to tap, whole villages are ringed yellow instead. Tapping one with a single legal slot places there; otherwise a picker beside the village offers its disciplines. Tapping elsewhere closes the picker, as Undo does.
- **Migrating.** Villages the player can migrate from are ringed yellow. The chosen origin's ring turns white and its reachable destinations are ringed yellow; choosing the origin again drops it. Strength tags of destinations are green when the village is stronger than the origin and red when it is weaker.
- **Considering a destination.** Hovering with a mouse or focusing a destination shows the migration: every arriving student stands on its slot with a yellow ring, and every student that would return carries a red cross. The panel says which village is stronger and by what. On touch the first tap does this and a second tap, or the Migrate button in the panel, commits it.
- **Since your last action.** Slots the others changed since the viewer last acted carry a yellow dot at the upper right of the token, and a crossed and fallen bridge leaves an arrow in the colour of the player who migrated. In History View only the action on screen is marked, and a finished game marks its last action.
- **History hover.** Hovering a turn in the history tab with a mouse shows that turn's marks in place of the others.
- **Telling a migration.** A migration is told, in the history tab, in History View and to waiting players, by a small map of the villages with an arrow from origin to destination in the acting player's colour, the strengths of both villages (green for the stronger, red for the weaker) with what broke a tie, the scholars that arrived, the scholars eliminated from the weaker village (rivals displaced from the destination, or the origin's students turned back, a displaced master and student shown as one stack), any student of a stronger origin returned because its own master and student already held the slot, and any village now at peace. A migration recorded before strengths were kept shows its map alone.
- **At peace.** A village at peace is darkened, its ground and its tokens alike, with the Peace marker left at full strength. Its tokens keep their marks.
- **Strength.** A village with scholars that is not at peace carries its strength on a navy banner at its upper left, drawn larger on a small board. A migration's origin and destinations turn it green or red as above. An empty village shows one only as a destination.

## Coexistence and precedence

- Only one action is active, so slot rings and village rings never show together, except that a small touch board shows villages in place of slots.
- Marks are drawn over village rings and under slot rings and the preview.
- A picker is offered only while the board is small and touched; otherwise its stage neither shows nor takes an Undo press.
- The Peace marker is drawn over its village's darkened ground and under its tokens, which are darkened separately.
- A hovered destination wins over one considered by touch.
- While a change is being presented (`updatingVisibleState`) targets, marks and the preview are not drawn, so none sits over moving pieces.

## Shared visual state

| State                                                 | Meaning                                                            | Producer                            | Consumers                       | Lifetime                                            | Validity                                                                                             |
| ----------------------------------------------------- | ------------------------------------------------------------------ | ----------------------------------- | ------------------------------- | --------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `activeAction`                                        | The action being taken                                             | Panel, as a staged selection        | Panel, targets                  | Cleared on each published state                     | Only while the action is open; a lone open action is automatic                                       |
| `origin`, `pickerVillage`                             | The village chosen, for migrating or for its slots                 | Board, as a staged selection        | Targets, preview, picker, panel | Cleared on each published state                     | Only while it is a legal origin, or holds a legal slot                                               |
| `previewDestination`, `confirmableDestination`        | The destination hovered or focused; the one touched                | Board                               | Preview, strength tags, panel   | Hover ends with the pointer or state                | Only among the origin's destinations                                                                 |
| `highlightedMarks`                                    | The history turn under the pointer                                 | History tab                         | Board marks                     | Ends with the pointer or state                      | Live View only                                                                                       |
| `marks`                                               | What changed, as slots and crossings                               | Recorded actions                    | Board                           | Follows the actions shown                           | Live: since the viewer's last action; History View: the action on screen; not drawn while presenting |
| `fliers`, `inFlight`                                  | Tokens drawn in motion rather than in their slots                  | Board animator                      | Board                           | One transition, cleared as it lands or is abandoned | Live, replay and state-only steps; never on silent restoration                                       |
| `arrivingPeace`, `departingPeace`, `departingBridges` | Markers, dimming and bridges drawn only while they arrive or leave | Board animator                      | Board                           | One transition, cleared as it lands or is abandoned | As above                                                                                             |
| `BoardAnimator.shown`                                 | The state the pieces draw                                          | Game State; the animator as it runs | Board                           | Follows `gameState` once published                  | Always                                                                                               |

## Motion

A placed scholar drops onto its slot. Migrating students lift off one after another, cross over the bridge and arrive: those that stay settle on their slots, losing the student's ring where they become masters, as any rival they displace rises and fades, and those that return rise and fade over the village. The bridge then falls into the chasm, and a Peace marker drops onto each village now at peace. All of it belongs to the action and plays on replay. A change with no action, such as Undo or stepping through history, takes 0.18 seconds: a token that left one slot for another of its discipline glides straight between them, and tokens, bridges and Peace markers that come or go fade. Showing another state at once, as a switch of view does, stops the motion and drops the rest of its replay.

## Render ownership

- `Board.svelte` is one SVG, back to front: board art, the darkened ground of villages at peace, Peace markers, bridges, village rings, tokens, the darkening over tokens at peace, marks, strength banners, slot rings, the migration preview, and tokens in motion.
- The board animator alone decides which tokens, bridges and markers are drawn while a change is presented; the board only draws its lists.
- Tokens take no pointer while villages are the targets, so a ring can be pressed through them.
- The village picker is mounted in the board's toolbar, inside the full-screen dialog, so it stays reachable there.

## Verification scenarios

Open each from the harness Scenarios menu.

- **Deploying:** every legal slot is ringed in Alice's colour; hovering one previews the token; placing it drops the token and marks nothing of her own.
- **Four guilds, midgame:** Recruit rings lone masters in yellow, outside the token; the recruited token carries the painted ring and the banner rises by one. Undo fades out the student and leaves its master alone.
- **Rulebook migrations, top right to top middle:** the preview rings four arrivals and the banners read green 9, red 5; on landing the Mask keeps its ring and the others lose theirs. Undo glides all four back and restores the rivals and the bridge.
- **Rulebook migrations, centre to its right:** three red crosses; the origin darkens as its marker lands. Stepping back and forward, and replaying, end with nothing in motion and nothing displaced.
- **Four guilds, midgame, on a phone:** Install rings villages; a village with several slots opens its picker, in full screen too; Undo closes it.
- **Last Peace marker:** migrating ends the game, names the winner, and marks the last action.

## Measured cost

WebKit at 390 x 664 @3x on Four guilds, midgame (2026-12-02, `tools/webkit-probe`): +364 MB over a blank page when opened, +386 MB previewing a migration, +413 MB peak after it; repaint 32 ms throughout, the two-frame minimum. The dev harness is about 270 MB of that.

# Coiffeur Jass UI interaction visual contract

## Visual intents

### Seats

- **Order:** I sit at the foot. Play runs clockwise, both in the rules and on screen: the next player to play sits on my left, the other on my right. The trick's places follow the seats (mine at the foot, theirs leaning in from the left and right).
- **Larger screens:** the two other seats sit in the top corners, and the trick centres in the room above my seat.
- **Phones** (640px wide or less): the table is 740 board pixels wide and as tall as the room's shape allows (780 to 1300). The side seats sit below the zoom controls in the top right corner; the trick grows into the room above my hand, up to 1.6 times.

### Cards

- **Faces** are drawn, not scanned: a cream card with the index over a small suit sign in the top-left corner, the same turned in the bottom-right, and a large suit sign in the middle.
- **Card style** is each player's own option (Options → Cards: Swiss or French), Swiss by default. Swiss: acorns, shields, roses and bells as flat inline drawings, indices A K O U 10 9 8 7 6. French: clubs, spades, hearts and diamonds (acorns, shields, roses and bells in turn), indices A K Q J 10 9 8 7 6, with hearts and diamonds printed red. The style changes every place a card or suit is shown or named (faces, contract chip, contract buttons, score sheet, history, hand summary, rules reminder) and nothing in the game itself. A card's tooltip and accessible name are its full name ("Ober of roses", or "Queen of hearts").
- **Backs** are a flat red stripe pattern inside a cream border.
- **Depth** is a flat offset shape behind each card; there are no blurred shadows or filters (docs/phone-rendering.md).

### Choosing a contract

- **Trigger:** it is my turn to choose. The action area lists my contracts still to play, each with its value (×1, ×2, ×3), and Pass when I may pass. In the barrel it says so and offers no Pass.
- **One step or two:** a suit, Obenabe or Undenufe is chosen with one click. A Joker, Slalom or Gustav is picked first ("Play Joker I how?"), then declared: a Joker offers every declaration by name (the four trump suits with their signs, Obenabe, Undenufe, and Slalom and Gustav with either first direction); Slalom and Gustav offer "Obenabe first" and "Undenufe first".
- **Undo** takes back a picked contract before it undoes a choice.
- While others choose, the action area says who is choosing.

### The contract in play

- The header shows "Choosing a contract" until a contract is chosen, then a chip with the declaration ("Roses trumps" with the suit's sign, "Undenufe · low cards win"); a Joker is marked "Joker I" or "Joker II". In Slalom and Gustav the chip adds the current trick's direction ("· now Undenufe"), and on my turn the action area says it ("This trick is Undenufe: low cards win.").
- In a trump contract my hand puts the trumps last, in trump order (Under, 9, Ace, King, Ober, 10, 8, 7, 6); otherwise the suits keep their Obenabe order.

### Playing a card

- **Trigger:** it is my turn. The cards I may play are ringed in gold; the rest are dimmed.
- **Pick then play:** the first click raises a playable card (green ring); a second click on it plays it. Dragging a playable card above my seat's name plate plays it at once.
- **Looking:** keyboard focus opens any card in the hand, playable or not; a card that cannot be played is `aria-disabled` and activating it does nothing.
- **Undo** takes back a raised card before it undoes a played one.

### Tricks

- A played card flies from its hand (or a seat's backs) to its place. The trick's winning card is ringed in blue and "… won the trick" shows under it; after a moment the trick slides to the winner's pile. With "Don't clear tricks" it stays until the next card is led.
- Each seat shows its won cards as a face-down pile and a count.

### Rules reminder

- A "?" button at the right of the header. Its card (choosing a contract, this game's contracts with their values, card order, card points, playing, scoring and how a tied row is settled) opens while the pointer is over the button or the card, and on keyboard focus. A click or tap pins it open until a second click, Escape, or a click elsewhere, since a phone has no hover. Card and rank names follow the card style.

### Roles

- While a hand is played, the declarer's seat shows a red "Declarer" badge under the name plate and each other seat a blue "Defender" badge; the player panels carry the same marks beside "Turn". None show while a contract is chosen or once the game is over.

### Player panels

- The Score shows the player's sticks and potatoes as on the score sheet; hovering it gives the score in numbers ("Score +2: 3 sticks, 1 potato"). With Numbers chosen it shows the signed number, and the counts of sticks and potatoes under it.

### Score sheet

- One row per contract of this game, with its value, and one column per player from mine; a filled cell holds the number written (a Joker's cell names its declaration in its tooltip). A Match row holds each player's sticks and potatoes from matches and hands without a trick; Points totals the numbers written.
- A row pays as soon as all three have played its contract: each cell shows its award to the left of the number. A complete row with equal scores is marked "tie" (tooltip: it pays after the last deal) until the tied rows are settled. A Score row gives each player's total.
- **Sticks and potatoes** (the default; Options → Scores → Numbers shows signed numbers instead): a stick is a stroke, a potato a ring. Each stick cancels a potato, drawn as the stroke through the ring, faded; the cancelled pairs come first, then the sticks or potatoes left, in groups of five. In the sheet sticks are green and potatoes red; with none, a faded 0.
- It sits under the player panels in the Players tab, and in the hand summary.

### End of a hand

- The hand summary opens over the table while the next contract is chosen and until the first card of the next hand: the declarer and how they played ("Hand 3 · Cora: Joker I as Slalom, Undenufe first"), each player's points and tricks with the declarer marked, any sticks or potatoes from a match or a hand without a trick, what the declarer wrote ("Cora writes 87"), and the score sheet with the new cell picked out.
- Under the outcome, a line for the row this hand completed: "Roses row complete: Ana takes 1 stick, Carmen 1 potato", or "… row tied: it pays after the last deal". After the last hand, a further line names how each tied row was settled.
- **Points breakdown:** each player's points open, on hover or keyboard focus, a card listing the point cards they won by suit (trumps first, each card's index and value, a total per suit), 5 for the last trick if they took it, and the total. A click or tap pins it as the rules reminder does. The summary opened from a hand's end in the history is the same component and shows the same breakdown. Closing it hides it until the next hand ends. Every hand's end in the history opens that hand's summary.

## Coexistence and precedence

- A raised card and keyboard focus: focus opens the focused card; without focus the raised card is opened.
- The rules reminder and the hand summary: both may be open; the reminder sits above.
- The hand summary and play: the summary sits over the seats while the next contract is chosen and its first card is awaited; playing that card closes it.

## Shared visual state

- **Picked card** (`pickedCard`): the card raised for play. Produced by the hand; read by the hand and the action area. It is a staged local selection, so Undo pops it first; it stops applying when the card is no longer playable, and every presented transition clears it.
- **Picked contract** (`pickedContract`): the Joker, Slalom or Gustav picked for declaring. Produced and read by the contract choice in the action area. It is a staged local selection, so Undo pops it first; it stops applying when the contract can no longer be chosen, and every presented transition clears it.
- **Shown trick** (`shownTrick`): the trick drawn on the table. Derived from the displayed state; the trick animator sets it to the trick a transition ends on before the state swap so arriving cards are drawn, and to the won trick while it is swept away. History steps and Undo show the end state directly within 200ms.
- **Flying cards** (`flyingCards`): the backs of a deal in flight. Set by the deal animator for a played deal only, cleared after its animation; history shows the new hand at once.
- **Hand may shift** (`handMayShift`): whether opening a card may slide its neighbours. Set when the player picks or focuses a card; every new state clears it so dealt and played cards are laid out at once.

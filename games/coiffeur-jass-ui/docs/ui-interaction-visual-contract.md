# Coiffeur Jass UI interaction visual contract

## Visual intents

### Seats

- **Order:** I sit at the foot. Play runs clockwise, both in the rules and on screen: the next player to play sits on my left, the other on my right. The trick's places follow the seats (mine at the foot, theirs leaning in from the left and right).
- **Larger screens:** the two other seats sit in the top corners, and the trick centres in the room above my seat.
- **Phones** (640px wide or less): the table is 740 board pixels wide and as tall as the room's shape allows (780 to 1300). The side seats sit below the zoom controls in the top right corner; the trick grows into the room above my hand, up to 1.6 times.

### Cards

- **Faces** are drawn (but see Swiss, 1850): a cream card with the index over a small suit sign in the top-left corner, the same turned in the bottom-right, and a large suit sign in the middle.
- **Card style** is each player's own option (Settings → Card style: Swiss, Swiss 1850 or French), Swiss by default. Swiss: acorns, shields, roses and bells as flat inline drawings after the signs of a printed Jass pack, the nut pointing up out of its cup, each led by its own colour so the suits tell apart at corner size (acorns green, shields blue, roses red, bells gold), with black indices A K O U 10 9 8 7 6. Swiss, 1850: the scanned faces of a pack printed in Hasle bei Burgdorf (public domain), the makers' words left on the aces of bells and shields, each with its index over its suit sign on a paper tab in the top-left corner; the suit signs elsewhere are cut from the same pack (all led by yellow, told apart by shape), the slate keeps the Swiss chalk signs, and names and indices are the Swiss ones. A picture that fails to load is asked for again; meanwhile a face shows as a plain index and sign, and a suit sign as the drawn Swiss one. French: clubs, spades, hearts and diamonds (acorns, shields, roses and bells in turn), indices A K Q J 10 9 8 7 6, with hearts and diamonds printed red. The style changes every place a card or suit is shown or named (faces, contract chip, contract buttons, score sheet, slate, history, hand summary, rules reminder) and nothing in the game itself. A card's tooltip and accessible name are its full name ("Ober of roses", or "Queen of hearts"). A card played, or cut to break a tie, is written in the history, in the line under the turn and in the hand summary as a small cream card holding its index and suit sign, with its full name as tooltip and accessible name.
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
- **Pick then play:** under **Click and confirm** (the default) the first click raises a playable card (green ring); a second click on it plays it. Under **One click** (`playOnClick`) a click or tap plays it at once. Dragging a playable card above my seat's name plate plays it either way.
- **Lift card under pointer** (`liftOnHover`, off at first): the card under the mouse rises 6% and opens as a picked one does. Only the card rises; its slot stays put, so the pointer never loses it, and a gap between cards keeps the last card lifted until the mouse leaves the hand. A touch never lifts a card.
- **Looking:** keyboard focus opens any card in the hand, playable or not; a card that cannot be played is `aria-disabled` and activating it does nothing.
- **Undo** takes back a raised card before it undoes a played one.

### Tricks

- A played card flies from its hand (or a seat's backs) to its place. The trick's winning card is ringed in blue and "… won the trick" shows under it; after a moment the trick slides to the winner's pile. With "Don't clear tricks" it stays until the next card is led.
- Each seat shows its won cards as a face-down pile and a count.

### Settings

- A round gold gear between the slate and the "?" in the header opens a menu hanging under it, after Königrufen's: **Card style** (Swiss; Swiss, 1850; French), **Hand** (Low → High, High → Low, and a Lift card under pointer box), **To play cards** (One click, Click and confirm) and **Tricks** (a Don't clear tricks box). On a short window it scrolls within the room below. A click outside or Escape closes it. Every choice is the viewer's own, saved per account, and never changes the game.
- On phones the hand number and contract take a line of their own under the turn and the buttons, so a long contract never pushes a button off the table.

### Rules reminder

- A "?" button at the right of the header toggles it, as the slate and settings buttons do; Escape or a click elsewhere also closes it. Hovering opens nothing.
- It holds: choosing a contract, naming Forehand (the player on the dealer's left) at its first mention; a table of this game's contracts with their value in sticks and a note each (Slalom and Gustav say the declarer chooses which direction comes first); one table of the cards from high to low, a column each for trumps and the side suits (grouped under "Trump contracts"), then Obenabe and Undenufe (under "No trumps"), with lines parting the trump contracts from Obenabe and Obenabe from Undenufe, each card's points in brackets; playing: one line for non-trump contracts, then a two-by-two grid for trump contracts (trumps led or another suit, against holding that suit or not), with the Puur as a footnote; scoring, with how this game settles a tied row, case by case (two tie for highest, two for lowest, all three tie), saying who takes the sticks, who the potatoes and who nothing, and when: at once when ties are cut for, after the last hand when the other contracts break them. Card and rank names follow the card style.

### Player status

- **Seats** carry a red "Declarer" badge while a hand is played, and a plain "Passed" badge for a player who has passed while the contract is chosen. Defenders carry none.
- **Player panels** name where the player stands in bold, at the left of the line with their cards: "Passed" or "In the barrel" while the contract is chosen, then "Declarer · Joker I as Roses trumps" or "Defender" while the hand is played. The line's left is empty before a player has passed and once the game is over. The panel's header holds "Turn", "Dealer" and "Forehand" only. On the table each seat's name plate carries a "D" chip for the dealer and an "F" chip for Forehand.
- **Source:** `standing.ts`, tested in `standing.spec.ts`.

### Player panels

- The Score is the signed number of sticks less potatoes; the points written appear only on the score sheet and in the hand summary, since they matter only for ties. Hovering the Score spells it out ("Score +2: 3 sticks, 1 potato"). The last line gives the counts of sticks and potatoes and the contracts left.

### Score sheet

- One row per contract of this game, with its value, and one column per player from mine; a filled cell holds the number written (a Joker's cell names in its tooltip how it was played, taken from the history once that hand's history has loaded). Everything on it is a numeral: a Match row holds each player's net from matches and hands without a trick; Points totals the numbers written; Score gives each player's signed total.
- A row pays as soon as all three have played its contract: each cell shows its signed award, green or red, to the left of the number. When the other contracts break ties, a complete row with equal scores is marked "tie" (tooltip: it pays after the last deal) until the tied rows are settled; when ties are cut for, the row pays at once.
- It sits under the player panels in the Players tab, and in the hand summary.

### Slate

- **Trigger:** a click or tap on the slate button (a framed slate with a five-bar tally), left of the gear. It opens over the table, dimming it; the × on its frame, Escape or a click outside closes it. It follows the displayed state, so in History View it shows the slate as it stood.
- **Display:** a traditional Coiffeur slate: dark board, pine frame, everything chalked. The left half holds the points written, as numerals, under each player's name; the right half holds the sticks and potatoes each settled row paid, under their initials (as many letters as tell the names apart). Contracts are marked by their suit sign in the viewer's card style, the card's own sign chalked in outline, or their first letter, with their value; on phones, which drop the names, the two Jokers read "J I" and "J II" (the numeral small). Heavy lines part the ×1, ×2 and ×3 rows. A tied row says "tied" across its right half until it pays.
- **Marks:** a stick is a stroke, the fifth of a group drawn across the other four; a potato is a ring, in groups of three. The Match row's left half shows sticks and potatoes from matches and hands without a trick, each potato a stick cancels struck through; its right half shows what each player has left once all theirs cancel, with the count in its tooltip.
- **Chalk effect:** the board, the frame and the chalk's grain are image tiles made by `scripts/generate-textures.mjs`. The grain is the board's colour in specks laid over the writing, so the effect uses no filter or mask (docs/phone-rendering.md).

### End of a hand

- The hand summary opens over the table while the next contract is chosen and until the first card of the next hand: the declarer and how they played ("Hand 3 · Cora: Joker I as Slalom, Undenufe first"), each player's points and tricks with the declarer marked, any sticks or potatoes from a match or a hand without a trick, what the declarer wrote ("Cora writes 87"), and the score sheet with the new cell picked out.
- Under the outcome, a line for the row this hand completed: "Roses row complete: Ana takes 1 stick, Carmen 1 potato", or "… row tied: it pays after the last deal". After the last hand, a further line names how each tied row was settled.
- **Points breakdown:** each player's points open, on hover or keyboard focus, a card listing the point cards they won by suit (trumps first, each card's index and value, a total per suit), 5 for the last trick if they took it, and the total. A click or tap pins it open until a second click, Escape or a click elsewhere. The summary opened from a hand's end in the history is the same component and shows the same breakdown. Closing it hides it until the next hand ends. Every hand's end in the history opens that hand's summary, with the score sheet as that hand left it: later hands' cells and awards are absent, and only the last hand's summary is headed "Final score sheet" and names the tied rows settled. When the history on hand does not reach back to the first hand, an earlier hand's summary shows the current sheet headed "Score sheet now".

## Coexistence and precedence

- A raised card and keyboard focus: focus opens the focused card; without focus the raised card is opened.
- The rules reminder and the hand summary: both may be open; the reminder sits above.
- The slate and the settings menu: opening one closes the other; both sit above everything on the table.
- The hand summary and play: the summary sits over the seats while the next contract is chosen and its first card is awaited; playing that card closes it.

## Shared visual state

- **Picked card** (`pickedCard`): the card raised for play. Produced by the hand; read by the hand and the action area. It is a staged local selection, so Undo pops it first; it stops applying when the card is no longer playable, and every presented transition clears it.
- **Picked contract** (`pickedContract`): the Joker, Slalom or Gustav picked for declaring. Produced and read by the contract choice in the action area. It is a staged local selection, so Undo pops it first; it stops applying when the contract can no longer be chosen, and every presented transition clears it.
- **Shown trick** (`shownTrick`): the trick drawn on the table. Derived from the displayed state; the trick animator sets it to the trick a transition ends on before the state swap so arriving cards are drawn, and to the won trick while it is swept away. History steps and Undo show the end state directly within 200ms.
- **Flying cards** (`flyingCards`): the backs of a deal in flight. Set by the deal animator for a played deal only, cleared after its animation; history shows the new hand at once.
- **Hand may shift** (`handMayShift`): whether opening a card may slide its neighbours. Set when the player picks or focuses a card; every new state clears it so dealt and played cards are laid out at once.

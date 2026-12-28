# Doppelkopf UI interaction visual contract

## Visual intents

### Seats

- **Order:** I sit at the foot. The other seats follow turn order clockwise: the next to play on my left, then the top seat, then my right. The trick's places follow the seats.
- **Side badge:** red for Re, blue for Kontra, under the name, once everyone knows the side. On my own seat my side shows from the deal as an outline only, until it is known. A side the player announced has a gold ring, and reads as what they said ("Re, no 90").

- **Schweine:** whoever declared Schweine has a pig’s head after their name and a pink ring around the name plate for the rest of the hand; for Hyperschweine the pig wears a crown. On their turn the gold ring goes outside the pink one. Their player panel shows the same pig with its name, after “Said”.
- **Caught foxes:** a small fox head after the won-cards count for each Ace of Diamonds another player put into a trick this player won: orange and white once the viewer knows the fox was the other side's, a white outline while either side is unknown to the viewer, and none for a partner's fox or in a solo, where foxes do not score.
- **Reservation round:** everyone answers at once. A plain dark badge under each name shows “Answered” once that player has, and under my own name what I said, Gesund or Vorbehalt, until play begins. The header reads “Reservations” while more than one player is still to answer. The answers and the reservations named show in the log once all have answered.

### Cards

- **Pack:** the Berlin pattern of Joh. Müller, Schaffhausen, with German corner letters (A 10 K D B 9). Cards are 389 wide to 540 tall everywhere (`CardAspect`).
- **Playable:** a gold outline. **Picked:** raised, with a green outline. **Not playable on my turn:** covered by a flat dark fill.
- **Trumps:** with “Highlight trumps” in Settings, a faint blue fill over every face-up trump of the game being played, in the hand, the trick and in flight. The dark fill goes over it.
- **Card chips in text:** every card named in running text (the history and the action area's last-step line, the five nines shown on a deal) is a card-coloured chip, as in Königrufen: suit then letter (♣D), cream with a thin border and a flat shadow, bold and a little larger than the text around it, red for ♥ ♦. Its tooltip and accessible name are the card's own (“Queen of Clubs”). History lines sit 5px apart to leave room for them. Descriptions are built as parts by `describeActionParts` and drawn by `DescriptionText.svelte`.

### The table on phones

- **Trigger:** the viewport is 640px wide or less.
- **Shape:** the table is 740 board pixels wide and as tall as the room under the action area allows (780 to 1300). The hand is one overlapping row across its foot, and the trick grows into the room above it.
- **Zoom controls:** top right, clear of the hand (bottom left on wider screens).

### The table on larger screens

- The table is 860 board pixels tall and 960 to 1200 wide, following the room, and is fitted up to 1.5 times its natural size.

### Depth

- Cards and plates have flat edges, and the felt darkens in its own gradient: no blurred shadows, filters or masks, which repaint slowly on phones (docs/phone-rendering.md).

### Action area

- The buttons follow the prompt at the left, on its row on a wide screen. The prompt and the announcements share a row, as tall without the announcements as with them, so the table keeps its size.
- **Reservation:** until I have answered, Gesund, Hochzeit when I hold both Queens of Clubs, Armut with three trumps or fewer, “Misdeal (Five 9’s)” with five nines as well, and behind “Solo…” the solos. A player forced into a compulsory solo sees only the solos.
- **Armut:** passing, my trumps start picked and stay so; I pick the rest to make three, and “Pass” sends them once three are picked. Giving back, I pick any three and press “Give back”. A fourth pick lets the first go. Asked, I see “Take” and “Decline”.
- **Schweine:** a ticked “Schweine” (or “Hyperschweine”) box while playing the first of my pair would declare them; unticked, it plays the card plainly. It is ticked again each hand.
- **Announce:** the next call my side may make, and behind "Higher…" the calls it may skip to. It shows whenever I may announce, on turn or off. "Last chance before your next card" shows while I hold the fewest cards the next call allows.

### Header

- The hand’s number, and beside it the game and whose it is (“Queen solo · Anna”, “Armut · Anna & Bert”) unless it is a normal one.

### Rules

- The (?) opens the rules in a dialog. Its trumps are the current hand’s. When they are not the usual ones, a pink line above them reads “This hand only” with what changed them and whose it is (“Schweine · Anna”, “Queen solo · Bert”), and the cards that rank otherwise than usual are outlined in pink: declared ones at the head of the list, a solo’s new trumps, and, among the other suits, a rank or a whole suit (♦) that a solo puts back.
- The other suits take two rows at most: suits with the same ranks share one, so ♥ stands apart only while ♥10 is a trump. In a row shared with ♣ and ♠, ♥10 is not outlined.

### Hand summary

- It opens over the table, below the top seat’s badge, when a hand ends. It stays through the next hand’s reservations, and goes when the next hand's first card is played, or when closed. A hand's end in the history opens that hand's summary again.
- How the score was reached runs in two columns where there is room. The score sheet scrolls when it is long, its head and total always in view, and never shows fewer than two hands; if that does not fit, the whole summary scrolls. A wheel or a finger on it scrolls it rather than zooming or panning the table; a pinch still zooms.

## Interaction

- **Playing a card:** the first click picks it and the second plays it, or it is dragged to the center. With "One click" in Settings, one click plays it. The card leaves the hand as it sets off. A hand's slots belong to their deal, so a hand's last card dealt again in the next hand is a new, visible slot.
- **Undo:** takes back a picked card first, then the last action.
- **Steps without an action** (Undo, history, catching up, reduced motion): every card goes straight to its new place in 0.2 s, a trick the step completes or takes to its winner's pile included. A step to another deal, a hand dealt again included, simply shows it. Each won trick has a caption of its own.

## Precedence

- A card flying over the table is above the seats and hand; the hand summary is above those.

## Shared transient state

| State              | Owner                   | Lifetime                                                                              |
| ------------------ | ----------------------- | ------------------------------------------------------------------------------------- |
| Picked card        | session `playSelection` | every new state clears it, except one whose actions are all announcements             |
| Armut cards picked | session `armutPicks`    | every new state clears it; Undo takes back the last pick                              |
| Declare pigs box   | session `declaresPigs`  | ticked again for each deal, a hand dealt again included                               |
| Solos shown        | `ReservationButtons`    | a new hand closes them; another player's answer leaves them open                      |
| Higher calls shown | `AnnounceButtons`       | every change to what I may announce closes it                                         |
| Trick on the table | session `shownTrick`    | set by the trick animator, held through a settings change, replaced by each new state |
| Flying cards       | session `flyingCards`   | cleared after the animation                                                           |
| Hand may shift     | session `handMayShift`  | every new state ends it                                                               |

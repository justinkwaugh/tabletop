# Königrufen UI interaction visual contract

## Visual intents

### Seats

- **Order:** I sit at the foot. The other seats follow turn order clockwise on screen: the next to play on my left, then the top seat, then my right. The rules' table runs anticlockwise, but play on screen goes clockwise (user's choice), and the trick's places follow the seats.

### The table on phones

- **Trigger:** the viewport is 640px wide or less.
- **Shape:** the table is 740 board pixels wide and as tall as the shape of the room under the action area allows (780 to 1300), so it fills the width and nearly all the height. Its height follows the room as the action area grows or shrinks.
- **Hand:** one row of larger cards (124 board pixels) across the table's foot, overlapping so each card's left edge and index stay in view.
- **Middle:** the side seats sit just below the top seat. The trick centres on the room between them and the hand and grows into it, up to 1.5 times while it would reach the side seats and up to 1.8 times once it is below them. The talon in the middle grows to at most 1.1 times, and sits low enough to clear the side seats.
- **Zoom controls:** top right, clear of the hand (bottom left on wider screens).

### The table on larger screens

- **Trigger:** the viewport is wider than 640px.
- **Middle:** the trick, and the talon turned up in the middle, centre on the room between the top seat and my seat (it ends at 153 board pixels and mine starts at 554), so a whole trick has about 54 pixels above it and below it, with the winner's caption in the space below.
- **Shape:** the table is 860 board pixels tall and takes the room's shape between 960 and 1200 wide, so a narrower window first draws the seats in and closes the hand up, and only then shrinks the table (playtest: at a 1000×900 window a hand card is 71px wide, where a fixed 1200 table made it 57px).
- **Hand:** a row of 112-pixel cards, each showing at most 62% of its width, so a full hand gathers in the middle of the table's foot and spreads only as far as the table's width less 200 pixels. Fewer cards close up the same way.
- **Fit:** the table fits the room under the action area inside a margin (12px above, 16px at the sides and below) and grows past its natural size up to 1.5 times, so a large monitor shows it bigger without it reaching the edges (at 2560×1277 it is about 1365×978). Zooming in stops at 1.5 times too.

### Depth

- **The felt:** a radial gradient that darkens towards the edge; there is no inset shadow.
- **Shadows:** cards, card backs, name plates, card chips, player panels and the menus cast unblurred offset shadows (a 1px edge under a card, deeper under a raised card or a menu). A hand card's rise is its only animated change; its shadow and dimming switch at once. Blurred shadows made the table repaint for about 400ms on a phone.

### Short names

- Cards are written as rank then suit (K♠, 10♥, Q♦); trumps as their pack prints them (21, or XXI with Industrie und Glück), the Sküs by name. A card's own hover tooltip and accessible name add the number to an Industrie und Glück trump, "XII (12)", since that pack prints no Arabic index; history chips read "XII". A called king is K♠, or "4th K" for the fourth king. The header reads "Hand 1/12".
- **Card faces that fail to load:** every face of the pack in use is fetched when the table opens (and again on a switch of pack), each failure retried three times with a growing delay. A card whose face fails is asked for again the same way; if it still fails, the card shows its name in its index corner ("J♦" in red, "XXI") on the cream face, so a hand never shows a blank (playtest). `CardImage` and `prefetchCardArt` in `@tabletop/card-games-ui`, used by `Card.svelte` and `GameTable.svelte`.
- **Contract terms:** the contract in the header ("Rufer · Anna · called K♥"), and the bid or contract on the "Highest bid:" and "Contract:" lines, looks like plain text, with a help cursor and no other mark. Pointing at it with a mouse drops its terms just below it, unless another menu (such as the announcements) is open; leaving closes them, and a click keeps them open until a click outside or Escape. A tap opens them on a touch screen and a tap outside closes them. The panel is the bid menu's dark green with a faint cream border, up to 340px wide, kept inside the window and under the contract as the page scrolls: the bid in gold ("Rufer (1)"), then its traits and notes, one note per line, in the game's talon rule. Keyboard focus rings the contract in gold and Enter or Space toggles the terms.
- **Card chips in text:** every card named in running text (the history, the action panel's last-step line, a timing warning) is drawn as a card-coloured chip: cream with a thin border and shadow, bold and a little larger than the text around it, red for ♥ ♦ and black for ♠ ♣, trumps and "4th K". Its tooltip and accessible name are the card's own ("XII (12)" with Industrie und Glück). A history line at 5px apart leaves room for the chips (playtest request: the called King's chip, used for every card). Descriptions are built as parts by `describeActionParts` in `actionDescription.ts` and drawn by `DescriptionText.svelte`; the bidding summary stays plain text, since it names no cards.
- **Called King:** wherever the table names the contract for everyone (the header from the call to the end of the hand, and the "Contract:" line during announcements), and in the history's call, the called King follows the word "called" as a card chip. Its accessible name is "the King of hearts" or "the fourth King". While the declarer calls, each King on offer is a button drawn as that chip, a little larger, rising on hover and ringed in gold on keyboard focus; its accessible name is "Call the King of hearts". Under ruleset 3 every King is on offer, the declarer's own too, with "4th K" beside them only when the declarer holds exactly three; when one of the declarer's own Kings is on offer the prompt reads "Call a king. Its holder becomes your secret partner; call your own to play alone."
- **Contracts and bonuses:** a round "?" in gold sits at the right of the header, beside Undo, at all times. It opens a dialog with every contract (value, teams, goal, talon, and its description beneath) and every bonus (silent and announced values, goal), with a note on solo doubling, the contracts that score fewer bonuses, and Kontra. Mondfang and Sküsfang are listed only where the game's options switch them on, and a game with the Emperor Trick adds a note on it. On a phone a contract's teams, goal and talon share a line under its name. Escape, the × or a click outside closes it (playtest).
- A seat's won cards are a pile and a number, with no word; the words ("8 cards won") are in its tooltip and accessible name.
- **Tricks in the history:** a faint full-width cream hairline (1px at 15%, 3px clear above and below) sits under each trick's lead, so every trick reads as its own block, newest first, and the first is set apart from the announcements; a Trischaken talon card stays with the trick that won it. No label (playtest request). `leadsTrick` in `history.ts`, tested in `history.spec.ts`.

### Looking at a hand card

- **Trigger:** the keyboard has moved focus to a card in the player's hand, or, with **Lift card under pointer** on, the mouse is over one, or (without either) a card is picked to play. Keyboard focus opens any card, legal or not, at any time: a card that cannot be chosen is still focusable, marked `aria-disabled`, and activating it does nothing. Without the setting, hovering with the mouse does not open a card or move the hand, and a touch never does.
- **Lift card under pointer:** the viewer's `liftOnHover` title preference, off at first, a box under Hand in the Settings menu. The card under the mouse rises 6% (a playable card no further than its own hover lift) and opens as below. Only the card rises; its slot stays put, so the pointer never loses it, and a gap between cards keeps the last card lifted until the mouse leaves the hand.
- **Display:** when the hand overlaps, that card opens until 80% of its width shows, so its picture can be seen as well as its index, and every other overlapped card closes up evenly to make room, so the row keeps its width. A hand that already shows that much of each card does not move. The cards slide (0.12s); nothing else on the table changes.
- **Pointer stability:** a card only ever gains width as it opens, and its neighbours give way on the far sides, so the card under the pointer stays under it: the first click or tap picks and opens the card, and a second on the same spot still lands on it and plays it.

### Playing a card

- **Trigger:** it is the viewing player's turn in play.
- **Emphasis:** the legal cards in their hand get a gold outline and lift on hover. The other cards in the hand are dimmed.
- **Prompt:** "Play a card: double-click or drag it into the center." ("Play a card to lead the trick: …" on a lead); under One click, "click" in place of "double-click".
- **Picking:** under **Click and confirm** (the viewer's `playOnClick` title preference off, as at first), a click or tap on a legal card raises it with a green outline, and the action panel asks "Click the active card again, or drag it into the center, to play it." Picking another legal card moves the pick to it. Undo drops the pick.
- **Commit by click:** a click or tap on the raised card plays it. Under **One click** (`playOnClick` on, set in the Settings menu), a click or tap on a legal card plays it at once, with no pick.
- **Commit by drag:** pressing a legal card and moving it more than a few pixels drags it with the pointer, above the rest of the hand. Releasing it anywhere on the table above the player's own name plays the card; releasing it at or below the name slides it back into the hand and plays nothing. The drop zone is not highlighted. A drag never counts as a click, so it does not pick the card.
- **Bonus timing warnings:** in a contract that scores every bonus, a card whose play now decides a bird or King ultimo gets a red outline and a small red "!" in its corner, and the action panel says why, one line per card in red: a bird in its own trick ("Played now, in the second-last trick, the Uhu scores 2 if it takes the trick, and costs 2 if not."), or, with two cards left, the card that would keep the Pagat or the called King for the last trick ("Keeps the Pagat for the last trick, where it scores 1 if it takes the trick, and costs 1 if not."). Only a card the player may play is warned about, and only when more than one card may be played; a card with two reasons (the Uhu in its trick beside the Pagat) gets one line with both. An announced bonus of the player's side is priced as announced, Kontras included. No warning for a bonus only the other side announced, which a silent try cannot score, nor once a Valat is announced (playtest). `bonusTiming.ts`, tested in `bonusTiming.spec.ts`.
- **Unaffected:** the talon and the seats.

### Choosing cards to lay away

- **Trigger:** it is the declarer's turn to lay away after taking talon cards.
- **Emphasis:**
    - Cards that may still be chosen get a gold outline.
    - Chosen cards rise and get a green outline.
    - Every other card is dimmed.
- **Action panel:** shows the count chosen against the count needed, and the contract's rule: ordinarily that Kings and the Trull stay and trumps go only when nothing else can; in Farbendreier that trumps go first, never Kings or the Trull, and that suit cards are shown. **Lay away** is enabled only when the count is complete.
- **Changing the choice:** choosing a chosen card again takes it back out. Undo takes back the latest chosen card.
- **Commit:** only **Lay away** commits.

### Choosing a contract

- **Trigger:** it is the viewing player's turn to bid, or to name the contract after “Mein Spiel”.
- **Bidding row:** the action area offers only **Bid ▾**, **Mein Spiel** (forehand's opening turn, with its meaning in a small line below) and **Pass** (when passing is allowed). **Mein Spiel** and **Pass** act at once.
- **Menu:** **Bid ▾** opens the biddable contracts in a table under the button row, across the action area (up to 1040px wide). It covers the top of the table but stops above the player's hand, so the hand stays in view; only when less than 160px is left does it run over the hand. A tap or click outside, **✕** or Escape closes it; choosing a bid closes it and bids. Naming after “Mein Spiel” uses the same menu behind **Name contract ▾**, already open when the turn starts. The menu follows its button on resize and scroll, and each opening starts with no bid previewed.
- **Rows:** one row per contract, cheapest first, in plain words: value (win and loss when they differ, Sechserdreier `4/−8`), contract, teams ("2 v 2", "1 v 3", "None" for Trischaken), goal ("36+ card points", "Exactly 1 trick"), talon ("Take 3", "To defenders", "Last trick", or "1 per trick" for Trischaken when the game gives the talon by trick, "Unused") and rule tags ("No bonuses", "Bonuses ×2", "No trumps", "Only Valat and Four Kings", "Open hands", "Opening only", "Names a bird"). No symbols, pips or glyphs.
- **Forehand's opening bid:** Sechserdreier heads the table, its row tinted gold and its name gold. Next come Rufer and Trischaken, greyed and tagged "After Mein Spiel": pointing at one or tapping it shows its description with "Say Mein Spiel first." but never bids. A gold rule separates them from the ordinary bids, cheapest first. Once "Mein Spiel" is said, Sechserdreier is no longer offered, and when it is passed out, Rufer and Trischaken are named in rank order like any other contract.
- **Besserrufer:** one row for every bird, placed where its cheapest open bird ranks, its value the range of the open birds ("3–9"; "7–9" over a Besserrufer Uhu). Its birds are the bids: Pagat 3, Uhu 5, Kakadu 7, Quapil 9 (the game plus the bird's announced value), each a button with its total; birds the player may not bid stay visible, dashed and disabled.
- **Wide menu (800px and up):** the table sits beside a pane. Pointing at a bid with a mouse, or focusing it from the keyboard, shows its name, value and description in the pane; clicking a bid makes it. Clicking Besserrufer holds the pane on it, listing the four birds one per line with each bird's goal, so the pointer may cross other rows on the way. The pane is empty until a bid is shown, with no instructions.
- **Narrow menu (phones):** each bid takes two short lines: value, contract, teams and a short goal ("36+ points", "1 trick"), then "Talon: …" and the rule tags. The pointed-at or tapped bid unfolds its description beneath it; Besserrufer unfolds its bird buttons in a row.
- **Touch:** without hover, the first tap on a bid shows it (pane or unfold) and a second tap bids; only then does the wide pane say "Tap again to bid." A tap's own enter and focus events never count as a preview.
- **Phones:** below 640px every choice button in the action area (**Bid ▾**, **Mein Spiel**, **Pass**) is smaller.
- **Bidding since my last bid:** while bidding goes on, a line under the action panel lists, in order and in the history's words, what the others said since I last bid, passed or said "Mein Spiel" ("Since your last bid: Bert bid Piccolo · Cora passed."), or since the deal before I have spoken ("So far: Anna said “Mein Spiel”."), so "Mein Spiel" and passes show without opening the history (playtest request). It is absent while nobody has spoken since, and in History View. `biddingSince` in `actionDescription.ts`, tested in `actionDescription.spec.ts`.
- **Highest bid:** while bidding goes on, every player sees a "Highest bid:" line under the action panel naming the holder and the bid with its value ("Besserrufer Uhu (5)"); its terms are in the bid's popup (see Contract terms), not on the line. It is absent until someone bids.
- **Called King in the talon:** the declarer sees **Give up** beside the two halves, with a line pricing both ways: giving up pays the game to each player, plus the named bird for a Besserrufer ("pay 5 to each player (game and Uhu)"); playing alone wins or loses the game from each, the bird still announced. The hand summary then lists the bird as announced and lost.

### Announcing

- **Trigger:** it is the viewing player's turn in the announcements, after the talon is settled (every contract but Trischaken).
- **Menu:** **Choose ▾** opens a table of the choices in the same menu as the bids (under the button row, stopping above the hand), already open as each announcement turn starts. A tap or click outside, **✕** or Escape closes it; the button, **Change ▾** once something is ticked, opens it again with the ticks kept. Beside it the confirm button reads **Pass** or **Announce**, so the two never share a word.
- **Table:** a "Bonuses" section for the bonuses the player may announce for their side, with labelled columns: a tick box, the bonus, its announced value (gold; doubled in Solo contracts, Valat as the game times eight), its silent value (blank when it scores only announced), and on wide menus its goal. Then a section per double word on offer, Kontra, Re or Sub, each with a note on what it doubles, listing what it raises ("Game", "Game with Anna", "Trull") with its value now and doubled. A row toggles its tick; ticked rows are tinted gold. A Besserrufer's bird, named with the bid, is already announced when the round opens.
- **Description:** on wide menus a pane beside the table describes the row pointed at with a mouse or focused from the keyboard ("Trull (2): Take Pagat, Mond and Sküs. Worth 1 unannounced."; "Kontra on the game: Doubles the game: worth 1 now, 2 after Kontra."). On narrow menus the row unfolds the same text in place. Without hover, a tap toggles the row and shows its description.
- **Confirming:** the action panel's button is the only confirmation: **Pass** while nothing is ticked, **Announce** once something is. The prompt line above it lists what is ticked, in the history's words ("Chosen: Trull · Kontra on the game"); the menu does not repeat it.
- **Phones:** the narrow menu keeps the tick, the name and both values on one line per row.
- **Contract line:** during announcements every player sees a "Contract:" line under the action panel naming the declarer's contract with its value, its terms in the same popup as the "Highest bid:" line, so bonuses and Kontras are weighed against it.
- **Everyone:** what each player has said this hand is on their player panel ("Said Pagat · Kontra on the game"), not in the action area.
- **Play:** a card that an announced bird of the player's side needs (Pagat, Uhu, Kakadu, Quapil) is not offered before its trick, unless nothing else may be played.

### Player panels

- **Motif:** a page of a Tarock score pad on card stock, ruled with a faint line under each entry, the player's colour as the header band.
- **Header:** the name, handwritten in the same pen as the scores (on the panels only; the seats keep the table's type), then Dealer and Forehand; the player to act has a gold "Turn" tag and a thicker gold edge, drawn as a ring outside the border so the panels keep their 8px gaps (playtest: the active panel touched its neighbour).
- **Tally:** the score handwritten in Sriracha (bundled, Latin subset, OFL; the user's pick, after Architects Daughter, over Kalam, whose "4" passes for a "9" (playtest), and Caveat and Handlee, whose "1" passes for a "7"), as on a paper score sheet, and beside it, in the same hand, the last four hands' changes, oldest first, the latest a little larger, green for a gain and red for a loss.
- **This hand:** where the player stands (during the auction their held bid "Bids Dreier", "Passed" or "Mein Spiel"; after it "Declarer · Rufer", "Partner", "Defender", or on my own panel "Secret partner"), with "9 in hand · 4 won" on the same line. A side shows only once the table knows it: declarer playing alone, the called King played (by declarer, it shows every other player as a defender), or an announcement for a side. Trischaken shows no sides.
- **Said:** the bonuses and doubles the player announced this hand, in the history's words.
- **No play aids:** nothing a player could work out from play (voids, birds still out).
- **Source:** `panelFacts.ts`, tested in `panelFacts.spec.ts`; the seat badges on the table stay as they are.

### Hand summary

- **Trigger:** a hand has ended and the next auction is running, or the game is over.
- **Display:** a panel in the middle of the table shows the contract, the declaring side's card points against the opponents' (for a negative game, the declarer's tricks, and a note when play stopped early; for Trischaken, every player's card points and tricks, with no made/lost verdict or score-sheet mark), what the contract needed, whether it was made, a line for any Kontra on the game and for every bonus scored, each a short phrase ("Declarer made Trull", "Defenders announced and lost Pagat (Kontra)") beside its points to that side, and a score sheet with a row per hand and a total row. The latest hand is highlighted and scrolled into view.
- **Closing:** the × hides the panel until the next hand ends. This is per viewer and lasts only for the page.
- **Score breakdown:** when anything beyond the bare game counted (a Kontra, a bonus, a Valat), the lines under the points add up the hand: the game with its Kontra ("Declarer lost the game (Kontra) −2"), then each bonus, every value being what it is worth to the declaring side from each opponent (the column is headed with their names), then who pays whom ("Anna & Bert pay each opponent 4."). Where defenders doubled a negative game separately, the game has a line per doubling defender and the total names each. A Trischaken lists its payments when 36 or more, or a player without a trick, counted ("Most card points: Anna pays Cora 1, Bert pays Dan 1", "Anna took 36 or more: pays 2 to each other player"), then everyone's change. A plain game shows no breakdown (playtest). `scoreBreakdown.ts`, tested in `scoreBreakdown.spec.ts`.
- **Scrolling:** a mouse wheel or a finger on the summary scrolls it rather than zooming or panning the table (a pinch still zooms), and the sheet shows a full-width scrollbar track. On wider screens the panel sits over the top seat, 540px tall at most, so the sheet holds most of a game. The sheet's head and total stay in view, and it never shows fewer than two hands: a long score breakdown runs in two columns where there is room, and if that is not enough, the whole summary scrolls.
- **From the history:** each hand's result in the history panel is underlined (dotted) and opens that hand's summary in a dialog over the page, its row highlighted and scrolled into view in the score sheet; Escape, the × or a click outside closes it (playtest).
- **Phones:** the panel moves up over the seats, below the zoom controls in the top right corner so its × stays clear, and is a little larger, its height following the table's, so the hand stays clear. Opened from the history, it fits the window, its text a little smaller.

### The talon on the table

- **Dealt:** face down in the middle of the table (where the trick will be) until the contract has used it, as two piles of three side by side, the halves it turns up into. A face-down talon waiting in the upper left is split the same way.
- **Turned up:** a contract that exposes it (Rufer, Besserrufer, Dreier, Farbendreier) turns it up in the middle as two halves side by side, larger than in the corner.
- **Choosing:** on the declarer's turn both halves get a gold outline and are each one click or tap target.
- **Before play:** the talon goes where it belongs, and nothing of it stays in the middle:
    - cards the declarer takes (the chosen half; all six in Sechserdreier) into the declarer's hand;
    - cards for the defenders, when declarer plays alone against three (the other half in Dreier and Farbendreier, and in Rufer when the called King was in the talon; the whole talon in Solodreier and Farbensolo), to the first opponent after the declarer, who gathers them;
    - cards for no team yet to the upper left, where they wait for the hand: Rufer's and Besserrufer's other half face up (the partner is secret), and the face-down talon in Solorufer, Trischaken and the negative games.
- **Trischaken talon by trick** (game option): the waiting stack in the upper left gives up its top card for each of the first six tricks and is gone after the sixth. The contract's descriptions (bid table, contract terms) say "First 6 trick winners each reveal and take 1 talon card" instead of "Last trick takes the talon".

### Open hands (ouvert)

- **Trigger:** in Piccolo Ouvert or Bettel Ouvert, a card has been led to the second trick (the state's `handsShown`).
- **Display:** each other seat shows its hand face up in place of the card backs, sorted like the viewer's own, one row for each suit and one for the trumps. In a row each card overlaps the last but for its corner index, and the row shows only the cards' index strip (54% of a card's width tall, 62% in the Minimal pack, whose suit sits under its rank), its lower half fading out into the table (a mask, small and only while hands are open; a painted gradient left an edge, since the table has no solid colour to fade into), 4px from the next, so the suits stay apart (playtest, chosen over two rows of whole cards, text by suit, and a band of all three hands). Cards are drawn 66px wide on wider screens and 94px on phones, whose table is scaled down; on a phone a row is at most 228px wide, a long row closing up like the player's own hand, so the hands clear each other and the trick. The Industrie und Glück pack prints no rank in its corners, so each of its open cards carries a cream tag in its corner with its rank and suit ("10♠", red for ♥ ♦) or a trump's Arabic number ("17", "Sküs"), which fits the strip where a Roman numeral is cut off, and shows a little more of each card (48% of the width; 35% on phones). Minimal cards show 38% of their width, for their two-figure indices. The seat across the table lays its rows side by side, 12px apart and wrapping within 560 board pixels (330 on phones), so its hand stays a line or two under its name, clear of the trick (playtest: stacked, its trump row ran under the trick); the side seats stack theirs. The viewer's own hand is unchanged.
- **Ends:** with the deal of the next hand.

### The trick just won

- **Trigger:** a trick's fourth card is played.
- **Display:** 0.4s after the fourth card lands, the losing cards go grey, the winning card stays bright, and what the trick gains stands beside it, on its player's side: its card points ("+9"), counted as the hand's result counts a pile of four cards, or "+1" in the contracts decided by tricks (Piccolo, Zwiccolo, Bettel). Only this trick's points show; no running total does (user's rule). `trickGain.ts`, tested in `trickGain.spec.ts`. Where the Emperor Trick house rule decided the trick, a caption says so instead ("Anna won the Emperor Trick"), as the history does. The trick then stays 1.4s after the winner is marked and slides to the winner's pile by itself, its cards turning face down on the way (0.32s, each card 0.02s after the last), its cards counted on the pile from then on, so no button acknowledges it. A player who ticks **Don't clear tricks** (the `keepTricks` title preference, off at first) keeps it on the table instead until the winner leads to the next trick, the lead acknowledging it (playtest requests). For them, as the led card sets off, the old trick slides to the winner's pile the same way and the led card follows it onto the table 0.12s later. The hand's last trick has no lead to wait for: it stays 1.5s, then goes before the deal. On a phone the caption sits on a dark pill over the foot of the bottom card, clear of my seat. `trickMotion.ts` in `@tabletop/card-games-ui` (`shownTrickOf`, `trickOnTable`) holds the rule, tested in `trickMotion.spec.ts` there.
- **Capture piles:** each seat shows how many cards lie face down in its capture pile, a large number beside a pile 18×27px: a dashed outline until its first card, then a face-down card in the backs' dark blue (a stack once it holds more than a trick). The pile shows from the first lead (and while a talon card is given for a trick), or earlier once it holds cards. A card counts when it is face down in a capture pile (user's rule): every card of a won trick and any talon card given for it (Trischaken talon by trick), the declarer's cards laid away face down (not those shown face up), and the talon cards the defenders' collector gathers. Cards waiting in the upper left do not count, nor does the last trick while it is still on the table. `wonCards.ts` holds the rule, tested in `wonCards.spec.ts`; the player panel shows the same number ("12 in hand · 8 won"). In the contracts decided by tricks (Piccolo, Zwiccolo, Bettel) the pile counts tricks instead, to agree with the "+1" on a won trick, and lies crosswise, as players lay tricks out to count them: one trick is a card on its side, more a card across another (user's request); the panel says "1 trick won".

### Card motion

- **A card played:** it flies from where it was held (my hand's slot, wherever a drag dropped it, an open hand's card, or the last card back of another seat) to its place in the trick, upright at first and turning into its place's lean as it lands (0.28s; 0.15s for my own card, which is already in view). The card leaves the hand as it sets off, and the next player's seat lights then; after a fourth card, the winner's seat lights when the trick is marked. The trick shows no winner until the card lands. A hand's slots belong to their deal, so a hand's last card dealt again in the next hand is a new, visible slot (playtest: a gap where that card should be).
- **A won trick leaving:** the fourth card's own play: the card lands, the trick can be read for 0.4s, the losing cards go grey and the gain fades in, the trick holds for 1.4s, then its cards slide one after another to the winner's trick pile, turning face down (narrowing to an edge and opening again) and shrinking to the pile's size without fading on the way (0.32s each), and vanish into it. The last trick of a hand goes the same way before the hand summary shows.
- **The deal:** after the last hand's trick has gone, the new hand leaves the dealer's seat in packets of fanned backs, in Pagat's order: one to each player in turn order from the dealer, one to the talon, then one to each player again (about 1.4s). Packets land on the seats, in my hand at hand size, and on the talon; the state swap then shows the hands.
- **The talon turning up:** the six cards slide out of the face-down stack in the middle to their places in the two halves, then each turns face up (narrowing to an edge and opening again), one after another (about 1s).
- **The talon leaving the middle:** cards for the declarer fly into the declarer's hand (mine: growing to hand size; another declarer's: onto their seat's backs), the chosen half first; cards for the defenders fly to their gatherer's seat; cards that wait glide to the upper left, shrinking to its size. A face-down talon moves as backs.
- **A talon card given for a trick** (Trischaken talon by trick): once the fourth card has landed, the top card of the waiting stack flies face up to the middle of the table, over the trick at the talon's middle size (0.45s), rests there for everyone to see (0.8s), then flies into the winner's pile, shrinking to the pile's size (0.45s); the pile's count then rises by one. The history says "Anna took the talon card 8". Undo and history steps move it straight between the stack and the pile (0.2s).
- **Laying away:** my laid-away cards fly from my hand to my name plate, shrinking and fading. Another declarer's seat lets that many backs rise and fade.
- **Undo and history steps:** every card goes straight to its new place at once, in 0.2s: onto the trick, back to its player's hand, or with a won trick to or from the winner's pile. Replaying history plays the full motion. With reduced motion, every change is the fast one, and the deal and talon do not move.
- **Interaction:** none waits on the motion beyond the session's own busy state, since the next player's turn starts when the state swaps after the motion.

## Coexistence and precedence

- Playing a card, choosing cards to lay away and taking a talon half belong to different machine states, so no two of them can be reachable at once.
- **Motion and the hand summary:** the last trick goes to its winner before the summary appears, and flying talon cards pass under the summary's layer.
- **The talon and the trick share the middle:** the talon leaves the middle before play starts, so the two never show together. The hand summary covers the next hand's talon during the auction until it is closed.
- **The hand summary and the trick never share the table:** the summary shows only during an auction or after the game ends, when the trick area is empty.
- **The trick just won and the next lead:** the next player can act only after the won trick has reached its pile, so a lead always starts on an empty table.

## Shared visual state

### Lay-away selection

- **Meaning:** the cards chosen so far to lay away, one staged-selection stage per card, all `manual`.
- **Producer:** the session (`toggleLayAway`).
- **Consumers:** the hand (chosen and choosable emphasis) and the action panel (count, **Lay away** enabled).
- **Lifetime:** cleared whenever a new state is presented. Undo pops the latest card.
- **Validity:** applies only while the viewing player can lay away. Otherwise the session derives an empty selection. History View never shows it, because no player can act there.

### Announcement selection

- **Meaning:** the bonuses and doubles chosen so far for this announcement turn, one staged-selection stage per choice, all `manual`.
- **Producer:** the session (`toggleAnnouncement`).
- **Consumers:** the announcement menu's tick boxes, and the action panel's "Chosen:" line and **Pass** or **Announce** button.
- **Lifetime:** cleared whenever a new state is presented. Undo pops the latest choice before any action undo.
- **Validity:** the session keeps only choices still on offer to the viewing player.

### Card picked to play

- **Meaning:** the legal card picked by a first click, a single `manual` staged-selection stage.
- **Producer:** the session (`pickOrPlay`).
- **Consumers:** the hand (raised card) and the action panel (second-click prompt).
- **Lifetime:** cleared whenever a new state is presented. Undo pops it before any action undo.
- **Validity:** the session shows it only while it is a legal play for the viewing player.

### Shown trick

- **Meaning:** the trick in play. A won trick is not on the table; its winner has taken it.
- **Source:** derived from the displayed game state, so History View and navigation show the trick as it stood at that step (empty right after a trick is won). The trick animator overrides it with the won trick, winner included, while the fourth card lands and the trick is taken; the next state supersedes the override.

### Flying cards

- **Meaning:** cards and packets crossing the table (the deal, talon copies, laid-away cards), placed in board pixels where they set off.
- **Producer:** `CardFlights`, for the deal and talon animators; cleared after the motion.

### Talon view

- **Meaning:** the talon as the table shows it: face down (two piles of three), two halves in the middle, a waiting half in the corner, or gone; and whether it is in the middle or the corner (`utils/talonView.ts`).
- **Source:** derived from the displayed game state; the talon animator overrides it with the view a transition ends on, so the halves can turn over and waiting cards glide in their new place, and the next state supersedes it. Automated in `talonView.spec.ts`.

### Settings menu

- **Display:** a round gold gear beside the (?) at the right of the header opens a menu hanging under it, its right edge on the gear's, in the dark green of the other menus: **Card style** (radio buttons Tarot Nouveau, Industrie und Glück, Minimal, then a Red 10–7 box), **Hand** (radio buttons Low → High and High → Low, then a Lift card under pointer box), **To play cards** (radio buttons One click and Click and confirm) and **Tricks** (a Don't clear tricks box). On a short window it stops above the screen's foot and scrolls. A click outside or Escape closes it. Every choice is the viewer's own, saved per account, and never changes the game (playtest: Justin asked for it in place of an Options box at the foot of each tab). `SettingsMenu.svelte`.

### Card style

- **Source:** the viewer's `uniformPips`, `classicDeck` and `minimalDeck` title preferences, saved per account, all off at first; the pack is Minimal if `minimalDeck` is on, else Industrie und Glück if `classicDeck` is, else the Tarot Nouveau (`chosenDeck`), and a choice in the menu sets both switches (`deckChoices`). `uniformPips` shows the red 1–4 as red 10 9 8 7, so they rank like the black suits' pips. Industrie und Glück swaps in the Tarock art as printed, for players who want the traditional pack; it prints no indices but Roman numerals on trumps. Minimal is a drawn pack: a large corner index (rank over suit symbol, repeated upside down in the opposite corner) and one large suit symbol in the middle, or the court letter over its suit, on plain paper; trumps carry only their number, in royal blue (#2b55c9), and the Sküs a blue eight-pointed star over its name. Its glyphs are Roboto Condensed Bold outlined into paths, so it looks the same everywhere.
- **Effect:** changes how cards look and how history text names cards for that viewer only, never the game.

### Hand order

- **Display:** a hand is laid out in blocks, the four suits alternating colour (♥ ♠ ♦ ♣) and then the trumps. Within each block the cards run from the weakest to the strongest, left to right: 7 8 9 10 J C Q K (red 4 3 2 1 J C Q K), and trumps I to XXI, then the Sküs.
- **High → Low:** the viewer's `handHighToLow` title preference, off at first, set by the Hand radio buttons in the Settings menu. It turns every block round, strongest first; the blocks keep their places. Open hands in ouvert games follow the viewer's order. `utils/handOrder.ts`, tested in `handOrder.spec.ts`.

## Render ownership

- **The hand's row, and the frame, edge, selection rings and shade of every card,** come from `@tabletop/card-games-ui` (`Hand`, `CardFrame`); this title keeps its packs, names, choices and warnings.
- **The card component** is the only renderer of card faces: the Tarot Nouveau from Grimaud's 1898 pack (BnF scans on Wikimedia Commons, public domain), rebuilt by an import script kept with the scans outside the repository: each card registered on its frame and cleaned, the maker's imprints and the library stamp painted out; each court's corner suit sign replaced by an index of K Q C J in a monoline slab (the Q's tail crosses the bowl and ends in a flat foot, after the Bicycle pack's) above the same sign, smaller, in the top-left and bottom-right corners; each trump's header rearranged into the modern layout, Vidaloka numerals in both corners, all set alike (one size, one baseline, condensed to 78%) and hugging the outer corners, and the 1898 ornament, made symmetric, between them; the Excuse given a star in each corner; and the pip cards laid out anew from the 1898 pips with indices in all four corners, their numerals in the court letters' slab. Under `classicDeck` it draws the Industrie und Glück faces, cut from public-domain photos of a Modiano printing on Wikimedia Commons (SPKW-Q2171) by an import script kept with the photos outside the repository: each trump and court card registered on its printed frame, pip cards centred on their pips, the paper evened and cleaned, the printer's name painted out of the diamonds and clubs Jacks and the maker's mark off the ace of hearts, and red 10–7 faces composed from the pack's own red pip and laid out like its black spades. Every pack shares one drawn back: navy filigree, a tiled scroll motif inside a running-scroll border, with a medallion at the centre, the same either way up. Each pack keeps its own proportion, 240:432 and 255:432, with corners rounded by 7% of the width, and cards of either pack stand equally tall: places are laid out for a 5:9 width, `--card-w`, faces and backs take the pack's share of it, the hand spaces that narrower width, and flights read a card's width from its height.
- **The seats round the table, a seat's name, badges and pile, the trick, and cards in flight** come from `@tabletop/card-games-ui` (`SeatRing`, `TableSeat`, `TrickArea`, `FlyingCards`); this title keeps its talon, open hands and captions.
- **Motion** belongs to the library's `TrickAnimator` and `DealAnimator`, and to the talon's animator in `src/lib/animators/`. A trick card's `fly` wrapper holds only the animator's transform; placement is on the place around it and the lean on the `tilt` inside it. `TablePlaces`, the library's `CardPlaces` with the talon's places added, is the one registry of where cards are drawn (hand slots, open-hand cards, seats, the talon, the board).
- **Card names in text** come only from `cardLabel` under the same card style, so the history and the table always agree.

## Verification scenarios

Each scenario is checked manually by a Playwright walk through the dev harness, unless marked automated.

1. **Playing:** on your turn in play, only legal cards are outlined, and a click plays the card. A followed suit leaves off-suit cards dimmed.
2. **Laying away:** choose three cards, then choose one again; it drops out and the count falls. Undo removes the latest card without undoing any game action. **Lay away** is enabled only at the full count. Staged-selection behaviour is automated in `stagedSelection.spec.ts`.
3. **Talon:** it lies face down in the middle during the auction, as two piles of three; both halves are outlined in the middle for the choice. After taking one in Rufer, the other half waits face up in the upper left; in Dreier it flies to the first opponent after the declarer; in Solodreier the talon flies there unseen; in Piccolo it glides to the upper left.
4. **Trick just won:** after the fourth card, with **Don't clear tricks** on, the losing cards stay grey with its gain beside the winner's until the winner leads, then slide face down to the winner's pile as the led card comes in; jumping in the history from one won trick to another shows the new trick's gain; the seat's count and pile update then. Undo of the lead brings the trick back from the pile. The trick diff is automated in `trickMotion.spec.ts`.
5. **Card style:** turning on red 10–7, or choosing Industrie und Glück or Minimal in the Settings menu, changes the hand, trick, talon and history names together, and the menu shows the setting. The card gallery at `/cards` in the dev app shows every card in every style.
6. **Two-click and drag play:** one click raises a legal card; a second plays it. Undo drops a pick. A drag released anywhere above the player's name, even at the table's edge, plays the card; a drag released within the hand plays nothing and leaves no pick.
7. **Bid menu:** **Bid ▾** opens the menu above the hand (at 390×844 it ends about 110px above it); an outside tap closes it and a reopened menu has no preview. At 1400×900 the wide table lists every opening bid without scrolling; pointing at a bid fills the pane, and clicking Besserrufer then moving diagonally to Quapil keeps the birds in the pane. At 390×844 the compact table shows; the first tap unfolds a bid and the second bids, and tapping Besserrufer unfolds its birds. After a Besserrufer Uhu the next bidder's Besserrufer row reads "7–9" with Pagat and Uhu disabled. After “Mein Spiel” and three passes the naming menu is already open, Escape closes it and **Name contract ▾** reopens it. Row text is automated in `bidRows.spec.ts`, bid names and summaries in `contractText.spec.ts`.
8. **Hand summary:** after a hand, the panel shows both sides' card points, the requirement, made or lost, and the score sheet whose totals match the player scores (automated in `scoreSheet.spec.ts`). On a phone it does not cover the hand.
9. **Announcing:** the declarer chooses Trull and Pagat and announces; the next player sees a Kontra row with Game, Trull and Pagat, and the declarer's panel reads "Said Trull · Pagat". At 390×844 the choices take at most three lines. After three passes play starts, and the hand summary lists the Kontra and both bonuses. Rules are automated in the logic package's `announcements.spec.ts`, `bonusScoring.spec.ts` and `definition/announcing.spec.ts`; text in `announcementText.spec.ts`.
10. **Card motion:** a played card, a dragged card, the 4th card of a trick and its sweep to the winner, the last trick of a hand and the next deal, the talon turning up, a taken talon half and laying away (Dreier), and the Sechserdreier pickup all move as described, at 1400×900 and 390×844, with no errors. Undo returns a card at once; stepping forward flies it in quickly; Play history replays the motion. The trick diff is automated in the library's `trickMotion.spec.ts`, the deal order in `dealOrder.spec.ts`.
11. **History:** stepping back into a laying-away position shows no chosen cards or controls, and the trick matches that step.
12. **Phone table:** at 390×844 and 375×667 the table fills the width under the action area, the hand is one row with every index visible, the zoom controls are top right, the talon halves fit inside the table, and the header reads like "Hand 1/12 Rufer · Developer · called K♥", the King in its chip. Text is automated in `cardStyle.spec.ts` and `actionDescription.spec.ts`.
13. **Looking at a hand card:** at 600×900 with a mouse, hovering across the hand moves no card; with **Lift card under pointer** on, the card under the mouse rises and opens. Picking the fifth card, or reaching it with the keyboard, opens it to 80% while the others close from 42% to 39%, and the row's width is unchanged. On a 390×844 touch phone, a tap opens the picked card and a second tap on the same spot plays it. The spacing is automated in `handSpacing.spec.ts` in `@tabletop/card-games-ui`.

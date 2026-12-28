# Vira UI interaction visual contract

## Visual intents

### Seats

- **Order:** I sit at the foot. Play runs clockwise, both in the rules and on screen: the next player to play sits on my left, the other on my right. The trick's places follow the seats.
- **Larger screens:** the two other seats sit in the top corners, the table centre strip between them, and the trick in the room above my seat, which stays empty during the auction.
- **Phones** (640px wide or less): the table is 740 board pixels wide and as tall as the room's shape allows (900 to 1400). The side seats sit below the zoom controls, the centre strip below them across the table; the trick grows into the room above my hand, up to 1.5 times.

- **Columns on a phone** are pages: at rest the table has the whole width, and one swipe turns to the players, history and chat (90% of the width, so the table's edge shows beside them) or back. A card dragged onto the table does not turn the page.

### Cards

- **Faces** are drawn, not scanned: a French pack (spades, hearts, clubs, diamonds; A K Q J 10 … 2), hearts and diamonds red. A card's tooltip and accessible name are its full name ("Queen of hearts"); a card named in text is a small cream card with its index and suit sign.
- **Backs** are a flat red stripe pattern inside a cream border.
- **Depth** is a flat offset shape; there are no blurred shadows or filters (docs/phone-rendering.md).

### Table centre

- The **Preference** card lies face up, with a legend naming Preference (its suit), Second Preference (the other suit of its colour) and the rest Common.
- The **stock** is a small pile of backs with its count; empty, a dashed outline.
- The **pool** is a stack of chips with the betar in it, and what they are worth in pinnar.
- The contract's stakes are not on the table (user, 2026-12-28: they seemed superfluous, though perhaps still helpful): the header's contract chip gives them (Contract terms, below).
- While a hand is played, a gold line says how the declarer stands: "Bert has 3 tricks of 7", or in a misär "Bert has taken no trick".

### Words

- **Plain** is a bid's colour only: a bid made plain names no colour and may take any trumps. **Common** is a suit only: the two suits of the other colour from Preference. A game pays the pinnar of the trumps named, so the bid menu's first column, headed Plain for the bids and Common for the gambling contracts, holds the Common rate. "Other" and "off-colour" are not used.

### Bidding

- **Bids are chosen in the bid menu** (below); the board itself shows no bid table, so the middle of the table is clear during the auction (user, 2026-12-28: the menu seems sufficient). The contracts are grouped as on the printed Vira bid table, in Gallardo's order: Positive buy contracts (begär and the spel), Gambling contracts (turné, vingel, tringel), Negative buy contracts (köpmisär), Gask contracts, Positive solo contracts and Negative solo contracts (solo misär), his names for them (user, 2026-12-28), in the menu and the contracts reference alike; beside a single contract the name is singular ("Positive buy contract"). A suit contract has a Plain / In colour / In Preference bid, each showing its pinnar, and a misär one. The Gask group holds gask 0 to 6, gök and vira, the contracts that take the whole stock; gök has one bid. A turné, vingel or tringel is one bid across three columns headed Common / Second Preference sign / Preference sign, showing the pinnar for the trumps turned. Every row has its contract's full name ("Köpmisär 1", "Solo petite misär"). Tringel 9 is absent when the game was set up without it. A bid's tooltip names it, what it pays and its pool rates (a plain gask 0 to 4 adds "or as a misär"). The suit signs heading the columns stand on cream, as in the table centre's legend: a black suit is lost on the menu's navy.
- **The high bid** carries a pawn in the bidder's colour in the bid menu's printed table. A plain "Passed" badge marks a seat that has passed; the high bidder's seat shows their bid.
- **Trigger:** it is my turn. While others bid, the action area names the last bid and the seats show the high bid and who has passed. The action area offers **Bids ▾**, and Pass when I may pass. A player ahead of the high bidder in precedence may hold: bids of equal value stay offered, the high bid's own among them, and the action area says so ("Björn bid 7-spel. Bid the same to hold, bid higher, or pass."); a player who may not hold is told "Bid higher, or pass." Forehand opens and is offered no Pass.
- **Passing over gök:** while the high bid is gök, the action area adds the low guards the player should hold to pass and those they hold, each guard's cards drawn as the history draws cards ("To pass a gök you should hold a low guard in 2 suits; you hold one in 1 suit: 3♠ 4♠"): each suit's smallest guard, its top card and the lowest cards under it that it needs. Short of them, the Pass button reads "Thief pass", in the danger colour, its tooltip giving the penalty. Nobody else is told until a won gök's summary names the thief. **Source:** `lowGuardsToPass` on the state, tested in the harness test.
- **One click or confirm** (Settings → To bid, `bidOnClick`, Click and confirm by default): under Click and confirm the first click picks a cell (green), and a second click on it or the "Bid …" button in the action area bids. Under One click a click bids at once. Pass is in the action area whenever a player may pass.
- **The bid menu** (after Königrufen's): **Bids ▾** (**Upgrades ▾** in the upgrade) opens a menu under the action area's button row, open at the start of each turn to bid (at a shared screen, for each player in turn) except while the last hand's summary shows, which Forehand reads first. It stops above my cards (unless less than 160px is left), scrolls, and keeps its title and column headings in view. A click or tap outside, **✕** or Escape closes it; the button opens it again. Choosing follows To bid: a picked bid is green, and a second click or the "Bid …" button bids. **Source:** `BidMenu.svelte`.
- **The printed table in the menu** (where the menu is 900px wide or more): Ray Gallardo's layout: navy, cream type, gold headings and pale small-caps group names. Each group but the negative solos keeps its columns, its name on a second line where they are narrow, and a contract starts a new band unless its group lies to the right of the last one placed, so the table reads band by band, left to right, from 1 to 40, in 18 bands. The negative solos are tucked under the positive buys and the gambling contracts, their heading on vira's band, their names across both, their pinnar in the last gambling column. Bids open to me are gold-ringed buttons, the held bid's dashed; the rest are faded bare numbers. The high bid's small pawn, in its bidder's colour, stands inside its cell at the left, its number beside it at full strength, so the pawn is never on a line between two cells. A turned contract's pinnar sit in equal thirds under the gambling contracts' three columns, which share the width "Common" needs. A name shows the contract's terms. **Source:** `rankedBands` in `bidTable.ts`, tested in `bidTable.spec.ts` (reading order).
- **The printed table on phones** (where the menu is narrower) (user, 2026-12-28): the same five columns and bands, but the cells hold only the contracts, rank and name ("Köpm. 1" and "Petite ouverte" where columns are narrow), from the first band with a bid open to me. Contracts closed to me are faded, and can still be read. The high bid's contract is dashed, its bidder's pawn in place of its rank. A tap on a contract fills the cell gold and tells it in a panel at the menu's foot, always in view: its Goal and Cards lines (More gives every term, Less folds them), over a large button for each of its bids, "Plain", "In colour" and "Preference" with their signs and pinnar, or one "Bid Turné 7" ("0, 1 or 1 pinnar, by the trumps turned"). The menu scrolls so the panel never covers the contract tapped. In a short menu (under 340px, as on a small phone or one held sideways) the panel gives only the goal, beside the name. To bid, a button there picks or bids; "Tap" replaces "Click" in the action area. **Source:** `BidGrid.svelte`; `openBands` and `shortName` in `bidTable.ts`, tested in `bidTable.spec.ts` and the harness test.
- **Undo** takes back a picked bid first, then a bid or pass until the next player has acted.
- **Upgrade:** when a solo, köpmisär or gask wins the auction, the declarer's bid menu (**Upgrades ▾**) offers every higher bid of its type (any colour), with the won bid, under the pawn, to keep it. The action area says "You won the auction with Solo 7. You may upgrade it…" with a "Keep Solo 7" button, and, once a higher cell is picked under Click and confirm, "Upgrade to …". The others are told the declarer is to keep or upgrade it.

### Contract terms

- **Popup:** a contract's name in the header chip, in the bid and upgrade panels ("Björn bid Gök."), and on the bid menu's names looks like the plain text around it, with a help cursor. Pointing at it with a mouse always drops its terms just below it (above, when there is no room below), over an open bid menu too, which stays open; leaving closes them, and a click keeps them open until a click outside, Escape (which leaves the menu open) or another name is pointed at. Only one contract's terms show at a time, and the pointer passes through those it opened to the names they cover. A tap opens them on a touch screen. The panel is dark blue with a faint cream border, up to 400px wide, kept inside the window: the contract in gold, then short labelled lines: Goal, Cards (what the declarer does before play), Or misär (gask 0 to 4), Your hand (when it is laid open), Upgrade, Passing (gök), Pinnar and Pool, with the rates after a second exchange or turn. After Königrufen's. **Source:** `ContractTerms.svelte`; `contractTerms` in `contractSummary.ts`, tested in `contractSummary.spec.ts` and the harness test.
- **The contract being played:** the header chip's popup gives only what still applies to this hand: its goal, the pinnar for the trumps named (or those still open), the pool's rates (after a second exchange or turn, those), and what omköp or a second turn has already paid; once play starts, no longer what to do with the cards. **Source:** `handTerms` in `contractSummary.ts`.
- **Contracts reference:** a round gold list button in the header, left of the "?", opens a dialog listing every contract the game offers, lowest first, each with its rank, name, group and terms. Escape, the × or a click outside closes it.

### Rules reminder

- The round gold **"?"** opens a pane under it (after Coiffeur Jass's), up to 480px wide and 640px tall, scrolling, nearly the screen's width on phones. Its sections, each a gold heading over the labelled lines a contract's terms use: The deal, Bidding, Before play, Omköp, Play and Payment. They follow the game's set-up (its number of deals; no tringel 9 when it is left out). A click outside, Escape or the "?" closes it. **Source:** `rulesText.ts`, tested in `rulesText.spec.ts`; `RulesHelp.svelte`.
- **Rules only**, no advice on play (user, 2026-12-28). Contract names take no article ("in begär, spel or köpmisär"). **Low guards** are set out a line each, as on Gallardo's table: 2, 4 x, 6 x x, 8 x x x, 10 x x x x.
- **The pool table** ends Payment, laid out as Gallardo's (user, 2026-12-28): the betar for a win, a simple loss and a codille without omköp and after it, first for "All contracts except…", then a row for each exception: gök (dots for omköp, which it has not), turné 8, vingel 6 and 7, vingel 8 and tringel 9.

### Trumps and cards

- **Turned cards:** in turné, vingel and tringel the cards turned up for trumps fly from the stock to the middle of the table, turning face up as they go, and lie there full-sized for everyone, captioned "Turned up for trumps" (": spades are named" once trumps are named), until the declarer draws them: the exchange flies them from the middle into the hand ahead of any cards from the stock. Undo and history show or remove them without the flight. When they show more than one suit the declarer names trumps from them ("Name trumps from the cards turned up for Vingel 6"); otherwise the game names the suit, and the history says "… are trumps, as turned". The exchange that follows needs at least as many cards as were turned ("Choose at least 2 cards, up to 13, to discard…").
- **Turning again:** after the first exchange the play-or-surrender panel adds "Or turn again", with its cost to each opponent in the first trumps (or "with no pinnar to pay"), and a "Turn again" button. Turning again turns new cards and names trumps afresh.
- **Köpmisär:** the declarer exchanges exactly the bid's number ("Choose 3 cards to discard…"), the same again in omköp; on Play they discard one more (two in köpmisär 1) "and play the misär with 12" before the opponents buy.
- **Naming trumps:** when the bid allows more than one suit, the declarer is offered each allowed suit as a button with its sign, its category and its pinnar ("Hearts · Second Preference · 2 pinnar"), left to right as the bid menu's columns run: the common suits, Second Preference, then Preference. This holds for plain and colour bids and for turned cards alike. When only Preference is allowed the game names it itself and no button appears. In a gask 0 to 4 bid plain the panel adds a "Misär" button (no trumps, with the misär's pinnar), and says both goals and the hand each is played with.
- **Exchanging:** the declarer (and in turn each opponent) clicks cards in the hand to mark them for discard (orange outline, raised); the button reads "Keep my hand" with none marked, "Exchange 3 cards" with three. Cards drawn cannot be taken back, so an exchange cannot be undone.
- **Consulting discards:** from my exchange or discard until the first card is led, my discards lie face up in a small row labelled "Your discards · until play starts" just above my hand at its right, and my history line names the cards I discarded and drew. From the first lead, and always in History View, the row is gone and the line reads "Bert exchanged 3 cards". Nobody else ever sees which cards I discarded or drew. **Source:** `consulting.ts`, tested in `consulting.spec.ts` and the harness test.
- **Discarding** (vira, gask, gök, misär): "Discard 13 cards" is enabled once exactly that many are marked; a misär's panel says the hand it is played with ("and play the misär with 12").
- **Keeping, in gask 1 to 6:** before taking the stock the declarer instead chooses the cards to keep: kept cards rise with a green outline (`kept`), as a picked card does, and the rest dim once enough are chosen. The button reads "Keep: 1 of 2 chosen", then "Keep 2 cards, take the stock"; the rest of the hand is discarded. In gask 0 there is no choice: taking the stock discards the whole hand.
- **Omköp:** after a first exchange the play-or-surrender panel adds a second choice, telling the declarer to click cards in their hand, with its cost to each opponent (or "There are no pinnar to pay"), and an "Exchange again" button that needs at least one marked card, or in köpmisär exactly the bid's number; until then it reads "Exchange again: 1 of 3 chosen". Beside the button, here and at Turn again, a small table sets the pool's betar won, lost and lost codille if the declarer plays now against those after omköp. **Source:** `OmkopRates.svelte`.
- **Cards in motion before play:** my discards fly face up, one after another, from my hand to the "Your discards" row, and the cards drawn for them then come from the stock face up into my hand. Another player's discards lift off their seat's backs, and as many backs fly to it from the stock. In vira, gask and gök the whole stock goes to the declarer as one packet; in gask 0 the declarer's whole hand is discarded first, as any discard (my cards to my discards row, another seat's backs lifting off and returning as the packet lands), and the packet follows. Undo and history steps move my own cards straight to where the step leaves them (to or from my discards, or the stock) within 200ms; other seats keep their count. **Source:** `exchangeAnimator.ts`, settled state tested in the harness test.

### Play or surrender

- Before the opponents buy, or before play when they cannot, the declarer is asked: Play, or Surrender. The panel states what surrendering costs now ("Surrendering pays 1 bet into the pool and 1 pinne to each opponent").
- **Surrender asks first**, whatever the click settings: the hand ends at once and the next is dealt, which Undo cannot take back. The question under the button names the contract and the cost, with Cancel and Surrender; Escape or a click outside cancels. **Source:** `SurrenderButton.svelte`, tested in the harness test.
- Waiting players are told whose decision it is and what it is.

### Playing a card

- As in Coiffeur Jass: playable cards are ringed in gold, the rest dimmed; under **Click and confirm** (default) the first click raises a card and a second plays it; under **One click** (`playOnClick`) a click plays it. Dragging a playable card onto the table plays it either way. **Lift card under pointer** (`liftOnHover`) lifts the hovered card. Undo takes back a raised card first.

### Tricks

- A played card flies to its place; the trick's winner is ringed in blue and the trick slides to the winner's pile. With "Don't clear tricks" it stays until the next card is led. Each seat shows its pile and a count.

### Settings

- The gold gear in the header opens: **Hand** (Low → High, High → Low, Lift card under pointer), **To play cards** (One click, Click and confirm), **To bid** (One click, Click and confirm) and **Tricks** (Don't clear tricks). Every choice is the viewer's own, saved per account.

### Header

- "Hand 3/9", then "Bidding" during the auction, or a chip naming the declarer and contract ("Bert: 8-spel in colour, hearts trumps"), which adds "after omköp" once the declarer has exchanged again or is turning again, so everyone sees the pool's rates have changed; a long one takes two lines. **Source:** `isAfterOmkop` in `contractSummary.ts`, tested in the harness test. Undo, Redo, the contracts list, the “?” and the gear sit at the right.

- **Undo and Redo** are drawn together, in place, while either has something to do, the other dimmed; before the first action neither shows. Undo takes back a pick first, then an action. A hold, right-click or down arrow on Undo lists the actions it may go back through, on Redo those it may bring back, each in the history's words. **Replay** takes Redo's place once the player has undone more than one action and then moved another way: it opens the list of the undone steps, those still possible to be played again. The lists and Restart turn's question look as the bid menu does. **Source:** `UndoRedo.svelte`, tested in the harness test.
- **Room:** the header lays itself out by its own width. Under 1100px Restart turn is its turned-back arrow alone; under 860px, as on tablets and phones, the hand and contract take a second line, clear of the buttons; under 440px everything in it is smaller.
- **Restart turn** comes just before Undo when the declarer's turn holds two or more actions that may still be undone, as when a solo is upgraded and its trumps named. It asks first, saying how many actions it takes back. The turn runs from the close of the auction until the declarer plays or surrenders; once cards have been drawn or shown in it, it no longer restarts, and bids and cards played are turns of their own. **Source:** `turnRestart.ts`, tested in `turnRestart.spec.ts`.

### Player panels and score sheet

- Each panel shows the player's balance in pinnar, signed, with "up 1 bet, 3 pinnar" beside it, their standing this hand ("Passed", the high bid, then "Declarer" or "Defender" once the auction is won, as Coiffeur and Königrufen mark them; the seat shows the same badge), cards in hand and tricks taken; its header holds Turn, Dealer and Forehand. Seat plates carry D and F chips.
- The score sheet under the panels has a line per hand: number, declarer dot, bid and trump sign ("misär" for a gask played as one), Won / Lost / Codille / Surr. (and "(omköp)"), what the hand did to each player and to the pool, all in pinnar, so every line adds up to zero; a line for the pool shared out after the last hand; a Total line, which adds up to zero too; and under it the pool in betar ("In the pool: 3 betar × 8 pinnar = 24 pinnar") (user, 2026-12-28). **Source:** `scoreSheet.ts`.

### End of a hand

- **Look and place:** the hand summary looks as the bid menu does (navy, thin gold edge) and stands in the middle of the table, above my seat and between the other two seats' cards, clear of the centre strip unless it is too long. On phones it is as wide as the table, in larger type.
- **Type:** one heading ("Hand 1: Anna won"), then gold labels and plain cream text, all one size and weight, in the lines a contract's terms use; no colours for a win or a loss, bold or greyed notes (user, 2026-12-28: the mix was ugly).
- The hand summary opens over the table while the next hand is bid, until the first bid. Its lines: **Contract**; **Result**, with the tricks taken and, when play stopped early, why ("Play stopped after trick 9, as no later trick could change the payment"); **Payment**, in words, any antes included; after a won gök **Passing**, the thief's penalty ("Cecilia passed the gök as a thief, holding low guards in 1 of the 2 suits needed, and pays Anna 3 pinnar"); and **Pool**. Below them each player's pinnar this hand, and **Stock left**: the stock unseen during play, face up, left to right in the order it would have been drawn. Cards left in the players' hands are not shown. After the last deal it adds the pool shared out. Closing it hides it until the next hand ends; every hand's end in the history opens that hand's summary. A wheel over the summary scrolls it while it has further to scroll that way; otherwise it zooms the table as anywhere else.
- Each hand in the history opens with who dealt it and the Preference card turned ("Cecilia dealt hand 1. 2♥ was turned: hearts are Preference"). The first hand, dealt as the game starts, reads this from the state while it is played and from its score-sheet record after.

## Coexistence and precedence

- A raised card and keyboard focus: focus opens the focused card.
- The hand summary and the bid menu: bidding closes the summary. The bid menu does not open by itself over it; opened, it covers it.
- The settings menu sits above everything on the table.

## Shared visual state

- **Picked card** (`pickedCard`): the card raised for play. Produced by the hand; read by the hand and the action area. A staged local selection: Undo pops it first; it stops applying when the card is no longer playable; every presented transition clears it.
- **Picked bid** (`pickedBid`): the bid picked in the bid menu under Click and confirm. Produced by the bid menu; read by the bid menu and the action area. A staged local selection, cleared the same way; it stops applying when the bid is no longer biddable.
- **Chosen cards** (`chosenCards`): the cards marked for discard or exchange, or in gask the cards to keep. Produced by the hand; read by the hand and the action area. A stacked staged selection: Undo unmarks the last card first; every presented transition clears it.
- **Shown trick** (`shownTrick`): the trick drawn on the table, as in Coiffeur Jass. History steps and Undo show the end state within 200ms.
- **Flying cards** (`flyingCards`): cards and packets in flight: a deal's packets, exchanged, discarded and drawn cards, and the stock taken in vira, gask and gök. Set by the deal and exchange animators, cleared after their animation.
- **Consultable discards** (`consultingDiscards`, `consultableActionIds`, `myDiscards`): derived from the displayed state and actions; false and empty in History View and once play starts.
- **Hand may shift** (`handMayShift`): whether opening a card may slide its neighbours; every new state clears it.

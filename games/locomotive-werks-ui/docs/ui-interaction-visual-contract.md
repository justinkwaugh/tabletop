# Locomotive Werks UI interaction visual contract

The board is drawn at the game column's width as two SVGs: a banner holding the column labels, which stays frozen at the top, over one row per locomotive, which scroll beneath it. Each row holds its Existing Orders dice, its generation numeral on a block of the kind's colour, its supply card count, its purchase, upgrade and income costs, its Initial Orders box, a plaque for each player's werk in that player's seat column, and its Customer Base: one box holding the dice as a stack, with a count beside it once it holds two or more.

Players act in the action panel. Each choice is a list there: the locomotives to develop, the werks to expand, the werks to sell from. The board mirrors the choice being made, with gold rings on what the panel's choices act on, but takes no press. The action panel carries the prompt, those lists, and the buttons that end the turn: Develop, Develop nothing and Done buying, with the automatic selling checkbox. It opens with the round's sequence of play (Development, Production Capacity or Capacity & First Sale under Buy and Ship, Production, Taxes, Market Demands) with the phase in progress filled in. Selling has its own box, the sell stage: a status line (Round, the sequence of play with the phase in progress as a dark pill, and the Player Order strip), a dark band, then SELL, HOLD and BILL OF SALE in equal thirds with one confirm, and the automatic selling checkbox bottom left. No selling-round number is shown anywhere. On desktop the box is 369 px tall in every state; on phones (below 640 px) its columns stack. When a round ends, each viewer steps through it in the live game: the track shows the ended round with Production, then Taxes, then Market Demands filled in, and the panel shows what each player sold, then the taxes, cash and new Player Order, then each locomotive's Market Demands change and rolls. A Next button moves on, the last one leads into the new round, and Skip goes straight there. The game does not wait for anyone: whoever acts next may act at once, and their own controls follow their review.

With the colour-blind setting, a title preference, every kind colour comes from the Okabe–Ito palette and each kind's shape appears in the board's side stripes, the player panels' bars and the locomotive badges.

## Visual intents

### Develop choice

- **Trigger:** the viewing player is acting in Locomotive Development.
- **Emphasized:** the action panel shows a button for each locomotive the player may develop and afford, with its badge and purchase cost. Pressing one fills it in gold and shows a Develop button priced at its purchase cost. When developing it would roll the next locomotive's Initial Orders die, a note says so, naming that locomotive, and that it cannot be undone; a development that rolls nothing has no note and stays undoable. Pressing another moves the choice there; pressing the chosen one again clears it. Develop nothing passes. On the board each of those rows gets a gold ring around its numeral, cards, costs and Initial Orders box, and the chosen row's ring fills.
- **Unaffected:** rows the player cannot develop or afford, and the werk plaques.
- **Input:** pointer click or touch tap on each button; keyboard Tab to it and Enter or Space. The board's rings take no press.

### Capacity planner

- **Trigger:** the viewing player is acting in Production Capacity.
- **Emphasized:** the action panel lists the player's werks, one line each, in board order: the locomotive's badge, its units as they will be once the plan is made, with `was N` beside them while that differs, a +1 button and an upgrade button (`→` and the newer werk's badge) per newer werk the player owns, each priced for one unit. A werk planned down to none fades. A press plans one unit and buys nothing. Buttons the planned cash or units cannot cover are disabled. On the board the player's plaques show the same planned units and `was N`, and fade the same way, but are not targets. The prompt shows the planned spending and the cash left. Below it, an unticked checkbox reads Sell everything automatically this round. Done buying, labelled with the planned spending, submits the plan in the order it was made, with that choice, as one action that ends the turn. A player who ticked it is not asked in their selling turns; their player card reads Selling everything automatically until Production ends, and History lists each such sale as auto-sold in their turn.
- **Unaffected:** other players' plaques and the rest of each row; the board's rows take no press.
- **Input:** pointer click or touch tap on each button and on the checkbox or its label; keyboard Tab to it, Enter or Space on a button and Space on the checkbox.

### Sell stage

- **Trigger:** the viewing player is acting in a selling turn, in Production or in Buy and Ship's first sale.
- **Emphasized:** the band reads Sell your locomotives and You have $N. Every werk that can sell starts in SELL as a button in its locomotive's colour: the locomotive, the engine's sale as a die change and the units it sells, and its income in a white tag (`+$N`). A die the sale lowers is drawn as a pip die → a pip die, with no numerals; a die the sale fills (it moves to the Customer Base) is the pip die with a dark tick badge and the word fills, with no arrow. A sale of more units than the highest die adds an italic `N units kept` line. Which die takes the sale is the engine's: an exact match fills before a higher die drops. A press moves the button to HOLD, where it turns white with its die greyed, `N units kept` and a Hold tag; a press there moves it back. The Bill of Sale lists every werk in board order: sold lines banded in the locomotive's colour (`Fast I · 3 sold, 2 kept ··· +$6`), held lines plain and saying Hold, then Total, Balance (cash after the sale) and the confirm: `Sell · +$N`, or a pale `Hold everything · pass` when everything is held, which sends no sales. The confirm never vanishes. With nothing in a column, SELL reads Nothing to sell: all held and HOLD Nothing held. Bottom left, an unticked checkbox reads Sell everything automatically for the rest of this Production; it is sent with the confirm, and a player who ticked it is not asked again until Production ends. On the board each werk that can sell gets a gold ring with its income (`+$N`) beneath its units, and a gold ring marks the order die the sale fills or lowers; a held werk's ring turns dashed and unfilled, its units fade, it reads held, and the die's ring goes.
- **Unaffected:** plaques without orders and other players' plaques. The box keeps its height whatever is held; on desktop a column with more buttons or lines than fit scrolls inside it, and the confirm stays put.
- **Phones:** SELL, HOLD and BILL OF SALE stack; sale buttons sit two across where they fit; buttons and the checkbox row are at least 44 px tall; the Bill of Sale shows Total and Balance on one line, and its confirm stays in view at the bottom of the screen while the Bill of Sale is on show (`position: sticky`).
- **Input:** pointer click or touch tap on each sale button, the confirm and the checkbox or its label; keyboard Tab to it, Enter or Space on a button and Space on the checkbox. UNDO takes back the last move or tick.

### Selling while someone else sells

- **Trigger:** the live game is in a selling turn that is not the viewer's, and the viewer is a player who either has their sales left to the engine (the automatic selling choice is on and they can sell) or has no turn left in this Production (nothing they can sell).
- **Emphasized:** the header reads `<NAME>'S TURN`; the band shows the seller's chip, `<Name> is selling now` and You have $N. With automatic selling on, SELL holds a plain note, not a button: `Your <locomotive> sells automatically on your turn · +$N`, with each sale's die change and units on desktop; HOLD reads Nothing held; the Bill of Sale shows the banded lines, Total and Balance, and where the confirm sits, an italic Sells on your turn. The checkbox stays bottom left, ticked, greyed and locked (disabled), with an italic `· change on your turn`. With nothing to sell, SELL reads Nothing you can sell: your turn is passed, with one reason per werk from the engine (`Passenger I: no Existing Orders`, `Fast I: all sold`); HOLD Nothing held; the Bill of Sale Nothing to sell, Total +$0 and Balance $N; the confirm slot and the checkbox row stay blank at their height (on phones the checkbox row is left out). The figures are the engine's plans as the dice stand now.
- **Unaffected:** the board; nothing in the box can be pressed. A player who still sells by hand, and spectators, see the waiting view.
- **Input:** none.

### Player Order strip

- **Trigger:** the sell stage, or a selling view while someone else sells.
- **Emphasized:** each seat in Player Order with its number and chip. Before the seller: `sold` with a tick on the chip, or `held` (held everything) or `passed` (passed over), italic with the chip faded, from that seat's turn in this selling round. The seller: a white ring and `now`. After the seller: `next` for the first who still has a turn in this selling round, nothing for the others who do, `auto` for those whose turn the engine will take, and `passes` (italic, faded) for those with no turn left; who has a turn comes from the engine (`hasSellingTurn`). The viewer's chip reads `you · …`. On phones the strip sits under Round, the pill and the phase dots; on desktop it sits at the right of the status line and wraps beneath the sequence of play when the line is too narrow.
- **Unaffected:** the other phases, whose action panel keeps the phase track without the strip.
- **Input:** none.

### Shipment dice

- **Trigger:** a Ship action, live or replayed, including one made automatically.
- **Emphasized:** a reduced order die flips closed and open on its new face; a matched or exceeded die slides along its row into the Customer Base, over the rest of the row. About a third of a second, and nothing else on the board moves.
- **Undo and history steps without their action:** the same motion within 200ms; stepping back slides the die out of the Customer Base or opens the restored face.
- **Input:** none of its own; it follows the action, Undo or history step that shows it.

### Dice roll

- **Trigger:** a Develop that rolls the next locomotive's Initial Orders die, or Market Demands' rolls, played with its action.
- **Emphasized:** each rolled die's face becomes a window on a reel of faces that spins, slows and springs back onto the rolled face; dice along a row stop one after another. A development's Initial Orders die slides into Existing Orders first.
- **Unaffected:** every die that is not rolled, the plaques and the rest of each row. Undo and history steps without their action show the dice at once.
- **Input:** none of its own; it follows the action.

### Round review

- **Trigger:** the live game shows a finished round's Market Demands that this viewer has not stepped past or skipped.
- **Emphasized:** the phase track shows the ended round, filling Production, then Taxes, then Market Demands, and the panel shows what each player sold, then the taxes, cash and new Player Order, then each locomotive's Market Demands change and rolls. A Next button names the next step (Next: Taxes, Next: Market Demands, On to Round N); Skip to Round N goes straight to the new round, and is not shown on the last step.
- **Unaffected:** the board, which shows the live Game State, and the game itself, which does not wait: the viewer's own controls follow once the review is finished.
- **Input:** pointer click or touch tap on Next or Skip; keyboard Tab to it and Enter or Space.

### Colour-blind colours and shapes

- **Trigger:** the viewer ticks Colour-blind colours and shapes under the player panels, a title preference kept for them across games.
- **Emphasized:** every kind colour comes from the Okabe–Ito palette, and each kind's shape appears in the board's side stripes, the player panels' bars and the locomotive badges.
- **Unaffected:** what any control does, and every other player's view.
- **Input:** pointer click or touch tap on the checkbox or its label; keyboard Tab to it and Space.

### Saving

- **Trigger:** the session is busy, a press saving or dice animating, while the viewer's turn or the round review is on show.
- **Emphasized:** the turn's confirm (Develop, Done buying, `Sell · +$N` or `Hold everything · pass`) reads Saving… with a small spinner, at the width of the wider of its two labels, and takes no press. Every other control in the action panel (the locomotive, capacity and sale buttons, Develop nothing, the automatic selling checkboxes, and the round review's Next and Skip) sits under a light veil over its own colours, with no hover or press; a unit the planned cash or units cannot cover stays the greyest beneath it, its price readable. UNDO stays where it is, greyed, with no reason. The spinner turns only while saving, and not at all with reduced motion.
- **Unaffected:** the layout: nothing moves or changes size between idle and saving, and the panel keeps the turn's choices on show rather than the waiting view. The board's rings stay. The round review stays on show at its step; its Next and Skip are inert while busy and live again when the save lands.
- **Input:** none: every pointer, keyboard and touch path above is inert while saving, and the session's staging calls and Undo do nothing.

## Coexistence and precedence

- **The three choices:** they belong to three machine states, so at most one is active and the board mirrors at most one. History View, a finished game and other players' turns show none, because each derives from the session's `myLiveTurn`.
- **The selling views:** the session's `sellView` picks one: the sell stage on the viewer's live selling turn, the automatic selling view or the nothing-to-sell view while someone else sells, or none (the waiting view). History View and a finished game show none.
- **Round review with a choice:** the review wins the action panel, the selling views included, until the viewer finishes or skips it; the choice's controls then show. The board mirrors the choice throughout.
- **Saving with a choice:** they coexist. Saving composes over the choice: the choice stays on show, veiled, with its confirm reading Saving…. The panel's view follows `myLiveTurn` alone, so it never flips to the waiting view mid-save, and `canAct` (`myLiveTurn` and not busy) gates every press.
- **Saving with the round review:** they coexist. The review stays on show at its step, its Next and Skip veiled and inert while busy, and live again when the save lands.
- **Dice motion with saving:** an animation keeps the session busy, so the Saving look shows over any choice on show while dice move.
- **Colour-blind shapes:** coexist with every intent, changing only colours and adding shapes.

## Shared visual state

### Chosen locomotive

- **Meaning:** the locomotive the player is about to develop.
- **Producer:** a press on one of the action panel's develop buttons; a press on another replaces it, and a press on the chosen one clears it.
- **Consumers:** the pressed button, the Develop button and its note, and the board row's filled ring.
- **Lifetime:** one manual stage: Undo clears it; Develop submits it, and the new Game State clears it.
- **Validity:** applies only while the player is acting in Locomotive Development and can still develop that locomotive.

### Capacity plan

- **Meaning:** the units the player means to add or upgrade this turn.
- **Producer:** the capacity planner's +1 and upgrade buttons; each press is one stacked step.
- **Consumers:** the plaques' units, the planner's units and buttons, the prompt's planned spending, and the Done buying label.
- **Lifetime:** Undo takes back one press at a time; Done buying submits it, and the new Game State clears it.
- **Validity:** applies only while the player is acting in Production Capacity.

### Automatic selling choice

- **Meaning:** whether Done buying asks for this Production phase's selling turns to be taken automatically.
- **Producer:** the checkbox in the action panel.
- **Consumers:** Done buying.
- **Lifetime:** part of the capacity plan's staged selection, so each tick or untick is one press that Undo takes back in turn with the planned steps. Done buying submits it, and the new Game State clears it.
- **Validity:** applies only while the player is acting in Production Capacity.

### Round review

- **Meaning:** how far the viewer has stepped through the last ended round.
- **Producer:** the review's Next and Skip buttons.
- **Consumers:** the phase track and the review; the action controls and waiting view show once it is finished. The waiting view leaves out the taxes and market, which belong to the review.
- **Lifetime:** keyed to the round's Market Demands action, so a new round's end starts a new review at Production; it is not saved, so a reload shows the latest review again.
- **Validity:** the live game only; History View and a finished game show none.

### Board step

- **Meaning:** the state the board draws while a shipment animates, which may run ahead of the shown Game State during a replay of several actions.
- **Producer:** the shipment dice animator, which sets it to the shipment's from-state, then to its to-state as the dice land, and only while the Game State it began under is still shown, so a view switch mid-animation keeps its own board.
- **Consumers:** the board's rows and werk plaques.
- **Lifetime:** cleared whenever a new Game State is shown.
- **Validity:** only while a transition animates.

### Held sales and automatic selling in a selling turn

- **Meaning:** the locomotives the player keeps back this selling turn, and whether their later selling turns this Production phase are taken for them.
- **Producer:** the sell stage's sale buttons and its checkbox; each press is one stacked step in one staged selection.
- **Consumers:** the sale buttons and the column each sits in, the Bill of Sale's lines, Total and Balance, the checkbox, the plaque marks, the order die rings, and the confirm's label (`Sell · +$N` or `Hold everything · pass`).
- **Lifetime:** Undo takes back one press at a time, holds and ticks alike, before any action; it clears whenever a new Game State is published.
- **Validity:** applies only while the player is acting in a selling turn; entries without orders are ignored.

### Saving

- **Meaning:** the platform session's `busy`: a press is saving, or the session is otherwise busy, such as while dice animate.
- **Producer:** the platform session.
- **Consumers:** the session's `canAct`, every staging call and Undo; the confirm's Saving… label and spinner, the veil over the panel's other controls, and the greyed UNDO.
- **Lifetime:** while the session is busy; the look and its guard end together.
- **Validity:** the live game; History View shows no controls to veil.

## Render ownership

### Board step

- **Visible result:** the rows and werk plaques drawn from the state a transition has reached, which may run ahead of the shown Game State.
- **Semantic input:** the session's `boardState`: the board step while a transition animates, otherwise the Game State.
- **Render owner:** the dice animators: the shipment dice animator for a Ship, and the dice roll animator for a Develop's or Market Demands' rolls. Only the animator of the transition being shown writes it, and only while the Game State it began under is still shown.
- **Affected layers:** the rows SVG (Existing Orders, Initial Orders and Customer Base dice) and the werk plaques. The frozen banner SVG and the action panel read the Game State, not the board step.
- **Relationships:** a sliding die is drawn over the rest of its row, beneath the frozen banner.

### Reels

- **Visible result:** the faces a rolling die spins through.
- **Semantic input:** the session's `reels`, by die id.
- **Render owner:** the dice roll animator, which sets them as a roll starts and clears them after its animations.
- **Affected layers:** the die faces in the rows SVG, each clipped to its die.

## Verification scenarios

| Intent or overlap                     | Start                                                                        | Input                                                                                | Expected                                                                                                           | After cancel or exit                                                           | Verification                                                                                                                                                                                                                                                |
| ------------------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Develop choice                        | Viewer acting in Development                                                 | Press Fast I, then UNDO; press it again and Develop                                  | The Develop button appears and goes; Fast I's werk opens                                                           | UNDO clears the choice; Develop ends the turn                                  | Automated: `tests/play.spec.ts`, "a locomotive is developed from the action panel, after confirming"                                                                                                                                                        |
| Develop note                          | Viewer acting in Development                                                 | Press a locomotive whose development rolls, then one whose development rolls nothing | The note names the locomotive that gets the die; no note for the other                                             | Clearing the choice removes the note                                           | Automated: `tests/play.spec.ts`, "says a development cannot be undone only when it rolls a die, naming the locomotive that gets it"; `src/lib/model/session.spec.ts`, "names the locomotive whose Initial Orders die it rolls, and none when it rolls none" |
| Capacity planner                      | Viewer acting in Production Capacity                                         | +1, UNDO, then +1, an upgrade and Done buying                                        | Planned units and `was N` show; the plan is submitted as one action                                                | UNDO takes back one press                                                      | Automated: `tests/play.spec.ts`, "the action panel plans units until Done buying, and Undo takes back a press"                                                                                                                                              |
| Automatic selling                     | Capacity under Buy and Ship, or a selling turn                               | Tick the checkbox, then Done or Sell                                                 | The player's later selling turns are taken for them                                                                | UNDO takes the tick back                                                       | Automated: `tests/play.spec.ts`, "a player who ticks automatic selling sells without being asked", "a player can ask to sell automatically in a selling turn"                                                                                               |
| Sell stage                            | Viewer in a selling turn with a sale that fills and one that drops           | Press a sale, then UNDO                                                              | Sales start in SELL with their die changes; the press moves one to HOLD and the Bill of Sale and confirm follow    | UNDO moves it back to SELL                                                     | Automated: `tests/play.spec.ts`, "a selling turn starts every sale in SELL; a press moves it to HOLD and back, and the Bill of Sale follows", "Buy and Ship sells straight after buying capacity"                                                           |
| Hold everything                       | Viewer in a selling turn with a sale of more units than the die              | Press the sale, then Hold everything · pass                                          | The button shows units kept; with all held the confirm reads Hold everything · pass and sends no sales             | UNDO before the confirm moves the sale back                                    | Automated: `tests/play.spec.ts`, "a sale of more units than the die fills it and keeps the rest, and holding everything passes"                                                                                                                             |
| Automatic selling while others sell   | The viewer ticked automatic selling and can still sell; another seat sells   | Press the checkbox                                                                   | The note, the Bill of Sale and Sells on your turn show; the checkbox stays ticked, greyed and disabled             | None                                                                           | Automated: `tests/play.spec.ts`, "with automatic selling on, another seat’s turn shows what sells on yours and locks the checkbox"; `src/lib/model/session.spec.ts`, "the selling box"                                                                      |
| Nothing to sell                       | The viewer has nothing left to sell; another seat sells                      | None                                                                                 | Nothing you can sell: your turn is passed, a reason per werk, Nothing to sell, Total +$0; nothing pressable        | None                                                                           | Automated: `tests/play.spec.ts`, "with nothing left to sell, the box says the turn is passed and why, while another seat sells"; `src/lib/model/session.spec.ts`, "the selling box"                                                                         |
| Player Order strip                    | Selling rounds 1 and 2                                                       | Sell, hold and pass through the rounds                                               | sold, now, next, passed and passes mark the seats; no selling-round number anywhere                                | None                                                                           | Automated: `tests/play.spec.ts`, "the Player Order strip marks sold, now, next, passed and passes, with no selling-round number"; `src/lib/utils/sellingOrder.spec.ts`                                                                                      |
| Sell stage on a phone                 | A selling turn at 390 px                                                     | None                                                                                 | The columns stack inside the screen's width, controls at least 44 px, the confirm sticky; 369 px tall on desktop   | None                                                                           | Automated: `tests/play.spec.ts`, "the selling box keeps its height on desktop and fits a phone with 44 px controls"                                                                                                                                         |
| Shipment dice                         | A Ship shown                                                                 | The action plays, or a history step without it                                       | Dice flip or slide; a step without the action within 200ms                                                         | Stepping back reverses the motion                                              | Automated: `src/lib/animators/shipmentDice.spec.ts`; `tests/play.spec.ts`, "the sale dice still animate on the board after a sale"                                                                                                                          |
| Dice roll                             | A Develop that rolls, or Market Demands                                      | The action plays                                                                     | Reels stop on the rolled faces, left to right                                                                      | Undo and history steps show the dice at once                                   | Automated: `src/lib/animators/diceRoll.spec.ts`; the motion itself manual                                                                                                                                                                                   |
| Round review with the action controls | A round has just ended in the live game                                      | Next, Next, On to Round 2                                                            | The track and panel step through Production, Taxes and Market Demands, then the controls show                      | Skip goes straight to the controls                                             | Automated: `tests/play.spec.ts`, "the round review steps through Production, Taxes and Market Demands", "the game does not wait for the round review"                                                                                                       |
| Colour-blind shapes                   | Any view                                                                     | Tick the checkbox                                                                    | Kind shapes appear in the board's stripes                                                                          | Unticking removes them                                                         | Automated: `tests/play.spec.ts`, "the colour-blind setting adds a shape to each kind"                                                                                                                                                                       |
| Saving with a choice                  | Viewer's turn with a choice on show, its save held open                      | Press each control and UNDO, and call the staging methods                            | The confirm reads Saving… in the same box; every control and UNDO are disabled; nothing changes                    | When the save lands, every control is live again and the confirm keeps its box | Automated: `tests/play.spec.ts`, "takes no press while a turn saves, and the confirm reads Saving… without moving"; `src/lib/model/session.spec.ts`, "while a press is saving"                                                                              |
| Saving with the round review          | A round review on show, the save of the press that ended the round held open | Press Next and Skip                                                                  | Both are disabled under the veil; the review stays on Production                                                   | When the save lands, Next and Skip are live again and Next steps on to Taxes   | Automated: `tests/play.spec.ts`, "the round review takes no press under the veil while a turn saves, and is live again when the save lands"                                                                                                                 |
| History navigation                    | Viewer acting with a choice staged                                           | Step back in history, then return to live                                            | History shows the past board with no rings and the waiting view; live shows the choices again, with nothing chosen | None                                                                           | Manual                                                                                                                                                                                                                                                      |
| Interrupted transition                | A shipment animating                                                         | Step to another history position mid-animation                                       | The new view keeps its own board; the old board step does not reach it                                             | None                                                                           | Manual                                                                                                                                                                                                                                                      |

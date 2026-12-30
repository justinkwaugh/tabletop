# The Great Zimbabwe table interaction and visual contract

## Visual intents

- **Sites.** With a tool in hand, every square a press can use carries an ochre dot: the
  squares a new monument may stand on, every square of every placement of the chosen craftsman,
  the empty squares for the Shaman's resource. The Rain Ceremony's dots are blue. Nothing else
  on the map changes. In the first monuments, the open starting areas are each a dark-edged
  ochre square instead, the printed start showing through, as no tool has to be chosen. Squares answer a click, a tap, or Enter when focused.
- **Placement in hand.** Pressing a dotted square with a craftsman chosen lays the tile there as
  a ghost with a bone outline, and pressing another dotted square moves it. A tile of two
  squares first lies the way it is printed; pressing a square of the ghost again turns it a
  quarter clockwise about that square, to the next way it fits. A tile of four squares lies with
  its corner on the pressed square where that fits, and has nothing to turn: a press on it
  leaves it as it lies. While the ghost is shown, every resource of the craftsman's kind within
  its range is framed in bone with a dark edge; a resource another craftsman of the same type
  reaches too has a thinner, fainter frame, as it does not make the placement legal. The action panel shows the tile in hand in the place of the tray and of the turn's other buttons, at their height: three price
  buttons when it is the player's first craftsman of its type, otherwise Place here. The price
  buttons sit directly under their own label, "Set the price of its goods", as one block, the
  prompt line says a price places the tile, and the "VR +N" badge stands beside the
  tile's cattle cost, the two costs of placing it together. Only that
  button sends the action. A dim line under it says how to turn the tile where it can turn, otherwise how to move it.
  Nothing opens over the map, so every dotted square stays in reach and the map does not move.
- **Square in hand.** The square chosen for the Shaman's resource, or the first square of the
  Rain Ceremony's water, is filled: ochre for the Shaman, blue for water. For the Shaman's square
  the action panel shows, in the same place, each resource's tile with how many are left; for the
  first square of the water it shows the water tile and its cost. For water, the dots give way to bone rings
  on the empty squares beside the first, and one press on a ring lays the tile.
- **One answer at a time.** While a tile or a square is in hand, a ritual is open, or prices are
  being set, the panel offers only that step's answer; Take a card, Set prices, the specialists
  and End turn are not drawn, and Undo in the header is the way back. With only a tool chosen and
  nothing yet on the map, they stay.
- **Setting prices.** In the prices panel each good has one slide with a stop for each price,
  1, 2 and 3 cattle. A bone block marks the chosen price and slides to the stop pressed, at once
  when the player asks for less motion; a stop the player may not choose is dimmed and takes no
  press. The slide only sets what Confirm prices will send. Where a price is itself the answer (the
  first craftsman of a type), the prices stay three buttons. A good with no price yet has no
  slide.
- **The square under the mouse.** While a monument is to be placed, a first monument or one
  built with the Monument tile in hand, the marked square under the mouse is filled ochre.
- **What a monument would reach.** With the Monument tile in hand, every craftsman a monument
  on the square under the mouse could take a good from is framed in bone, cased dark: within
  range, or by way of other monuments as hubs. A primary craftsman whose good a secondary on
  the map now works on serves no ritual, so it is not framed, nor is a secondary with no
  primary in its own reach. A craftsman reached only through hubs carries a plain dark tag,
  "1 hub", "4 hubs": the fewest hubs between the square and that craftsman, not those a
  secondary's own supply would add (the owner's choice, 2026-12-14). The tag sits across the
  tile's top edge, half above it, so that on the smallest tile it hides neither the art nor
  the price. The frames say reach only, not whether the craftsman has resources left this
  round. They are the mouse's alone and nothing is staged: they go as the mouse leaves the
  square, and as the squares on offer change. A touch shows none, since a tap builds; the
  owner chose to leave it to the mouse (2026-12-14), against the rule of
  `docs/game-ui-layout.md` that what a hover shows has a tap path.
- **Raisable monuments.** With no tool in hand, each of the player's monuments that a ritual can
  raise now is marked twice, so it is found at a glance at map scale: a thick ochre frame with a
  dark edge that reaches a little past its square, filled ochre under the discs, and a dark round
  badge with an ochre up arrow on the square's top right corner, drawn over the pieces. The
  frame alone was too quiet, and a ring round the discs could not be seen. Both are still: no
  pulse. Pressing one starts a ritual for it; its frame and arrow turn bone and the others lose
  theirs until the ritual is put down.
- **Ritual routes.** While a ritual is in hand the map draws its goods: an ochre
  line from the monument to each craftsman by way of any hubs, a bone line from each craftsman
  to the resource it uses, and a bone ring on each of those resources. Every line follows the
  squares its leg steps through, the squares of a body of water it crosses included, and ends in
  the middle of the square of a craftsman tile nearest the way, never the middle of the tile;
  none is drawn as the crow flies. Ochre lines are drawn over bone ones, so a bone line that
  shares a step with any ochre line on the map is moved, the whole of it, a lane to its left, and
  runs beside the ochre instead of under it; its ends then sit a lane off the middle of their
  squares. Ochre lines stay in the middle and merge where they share the way. The action panel lists
  the same goods, the cost, and how much of it is hub fees. The ritual first drawn is the one
  that costs the player least among those that leave the most of the player's other monuments
  raisable on the same turn, together and with the cattle left: more monuments first, then
  higher ones. Raise in the panel sends the action, and is the only thing that
  does. Pressing the chosen monument again puts the ritual down; pressing another marked
  monument moves to that one.
- **Ritual choices.** Whole marks are what the ritual uses; dashed marks are what it could use
  instead. Every craftsman and resource that some ritual the player can pay for would use, and
  that the ritual in hand does not, carries a dashed bone mark: a ring on a resource, an outline
  inside a craftsman's tile. Pressing one brings it into the ritual, and it then carries an
  ochre ring or outline as something the player asked for. Pressing a craftsman or resource the
  ritual uses leaves it out, where a ritual can do without it, and another takes its place; what
  was left out carries an oxblood dashed mark and can be pressed back in. Nothing else on the
  map answers a press, so no press ends without a ritual: a part no ritual could use, or one no
  ritual can do without, is not a press target and carries no dashed mark.
- **What a press changes.** The latest press is always met. Earlier presses are kept while a
  ritual the player can pay for still meets them, and are let go, oldest first, when it cannot;
  their ochre and oxblood marks go with them. Everything the player did not press for is
  chosen as the first ritual is, and among rituals of one cost the one that keeps the most of
  what is drawn, giving up first what came in last. So pressing each craftsman and resource of a
  wanted ritual, in any order, ends with that ritual, and nothing has to be left out first.
- **What a ritual leaves open.** Where the cheapest goods would leave fewer of the player's
  other monuments raisable this turn than other goods would, a line under the goods says so,
  led by each such monument as a disc in its owner's colour with its level. With the goods that
  keep them open in hand it reads "Keeps your level 4 monument raisable this turn, for 1 more
  than the cheapest goods", with a quiet "Cheapest" button and that ritual's cost. Pressing it
  draws the cheapest goods instead, and the line turns to a warning in brighter text, "Your
  level 4 monument can’t be raised after this", saying whether the goods or the cattle left
  hold it back, with a "Keep it open" button that goes back. Goods the player pressed for that
  hold a monument back bring the warning with no button; Undo takes the press back. Both
  buttons are local selections that Undo takes back, and neither sends anything.
- **Used resources.** A resource used this round carries a bone cross, and "×2" beside it once
  Atete's player has used it twice. Atete's player reads each use as one stroke: a resource
  used once, by anyone, carries a single diagonal and still has a use left for them; the second
  use completes the cross, with no "×2". The marks belong to the game state and show in every
  view.
- **Craftsman ownership and price.** Each craftsman tile has an inner frame in its owner's
  colour and a disc in that colour at its corner with the price of its goods.
- **History trace.** While History View shows a step, the pieces it happened on carry a bone
  outline, one around each piece: the monument built or raised (Anyanwu's raise too), the
  craftsman placed, the craftsmen and resources a ritual used, the tile a specialist laid. A
  craftsman is outlined whole, never square by square. The rest of the board is dimmed under a
  flat shade, as in the map at a step, so the pieces of the step stand out; a step with nothing
  on the map (a gift, a card taken, a price set) leaves the board undimmed. The action area gives the step as the
  history writes it. Stepping passes over an end of turn, which changes nothing to look at and
  has no line of its own, so a step never stops on a turn that has only begun; when one is
  reached by a jump, the step before it shows in all three places: the map's outline, the
  action area and the filled line of the list.
- **The map at a step.** A line of the history never moves the table back. A line whose step
  changed the map (a monument built or raised, a craftsman placed, water or a resource laid)
  is a button, marked by a small map sign at its end; the others are plain text. Pressing it
  opens a modal dialog with the step's line as its heading and the whole map as it stood once
  the step was done: the pieces the step set down or used are outlined in bone, each piece
  whole, and the rest of the map is dimmed. The map there is still and nothing on it can be
  pressed. Stepping through the game stays with the history controls.
- **A ritual's goods at a step.** The map of a step that raised a monument lists the goods the
  ritual used between its heading and the map, each as the ritual panel shows a good: its
  picture, who was paid what, any hub fees, and what it cost. Each is a button. Pressing one
  draws that good's way on the map as a ritual in hand draws it, ochre from the monument to
  the craftsman by way of any hubs and bone from each craftsman to its resource, and narrows
  what is outlined to that good: the monument, its craftsmen and resources, and the hubs it
  passed. Pressing it again goes back to all the goods with no lines; pressing another good
  moves to that one. A step that raised nothing has no such list.
- **Map at rest.** The map opens zoomed all the way out, the whole of it inside its frame, on a
  phone as on a wide screen. The player zooms in to work on a part of it.
- **Map controls.** Zoom in, zoom out and full screen lie over the bottom left corner of the
  map's frame. While a finger, or a pressed mouse button, is on the map they are not drawn, so
  the squares under them show while the player is at the map; they return as it lifts.
- **A piece set down.** A piece a step lays on the map is seen landing: a monument, each disc a
  raise adds to one, a craftsman's tile, the Shaman's resource and the Rain Ceremony's water. It
  starts a little above its square and a little large, falls onto it gathering speed, and gives
  slightly as it lands, about 0.4 s in all; the discs a god adds at once land
  one after another. A tile the player has just seen lying on its site as the tile in hand is
  only pressed home. A raise keeps its routes drawn while the disc falls. A step taken back, or
  a step through history without its action, fades the piece out or in within a fifth of a
  second. A jump of more than six pieces, a page load, a sync and a switch of view show the map
  as it is, and so does every step for a player who asks for reduced motion.
- **History.** The record is read by round and phase. A turn of Religion and Culture is one flat
  panel headed by a band of the empire's colour carrying its plaque and name, and each step under it is led by what it was
  about: the monument as a disc in its owner's colour with the level reached, the craftsman's
  tile, the god's or the specialist's card. The words follow without the name: "Raised to
  level 3 with" the tiles of the goods "for 8" and the horned head; a VR that moved is the
  oxblood badge "VR 30 → 35". What followed from a step stands dim under it: hub fees, the
  price asked, each price changed with its tile, the notes of the cards at work. Gifts and
  passes are one line each, led by the giver's plaque; the last pass shows the order of play
  as a row of plaques and what each plaque paid, Shadipinyi's plaque shown as itself after its
  player's own. Revenues are a table of plaque, name and the
  sum collected, with income and cards apart where both paid. The step History View shows is
  filled ochre.
- **Cards.** Every god in the game, every specialist, and the technologies are one list. Its
  column is headed Gods / Specialists / Technologies, and a press on one of the three brings
  that part to the top; the dialog is headed Cards. Each craftsman is one entry: its tile, what it works on and what it makes drawn as
  resource and tile art with an arrow, then its cost, its victory points and its
  three tiles drawn small, the ones on the map dimmed, so what is left to place is seen without a count; a technology card shown in full draws the same three beside its cost and says "1 of 3 left". Beside its name, the oxblood "VR +N" badge of the tray says what a first
  tile would add to the reader's VR, and is absent when no card is left for them. Under it stand
  the empires that hold its technology, each a plaque, a name and the price of their goods, the
  player's own with an ochre edge; a press on one shows that card in full. A card the player may take has its button; a card they may not says why once for the
  section, or on the card when the reason is the card's own. A card held by another
  empire is dimmed, and for the player whose turn it is to choose so is every card they may not
  take now; their own cards never are. The list has a column of its own
  after the map: beside it on a wide screen (1280px and up), and on a phone one swipe past it,
  where the three columns snap a page at a time and the map rests with a sliver of each
  neighbour showing. Take a card in the action panel brings that column on screen and outlines it; taking a card
  brings the map back. The header has no cards button there. Between a phone and a
  wide screen there is no room for the column, and Take a card and the header's Cards open the list as a modal
  dialog, which taking a card closes. The Shaman and the Rain Ceremony leave their tool in hand,
  so the next press is on the map.
- **Price on a held technology.** A technology thumbnail in an empire's panel carries the price
  of its good as a dark tag in the card's corner, the number beside the cattle head. It is
  square, never a disc: the discs in that panel are the empire's monuments. Ogun's card has no
  tag, here and among the holders in the cards list, until its first Blacksmith sets the price;
  shown in full it says so. In a game that priced it as it was taken, the tag shows that price
  until the first Blacksmith asks again.
- **A count of cattle.** Wherever cattle are counted, the number and the horned head are one
  piece of text: the head stands on the number's baseline, a little taller than the figures
  and centred on them, with the same gap, in every panel, button and tag. It takes its size
  from the text it stands in and is never sized or placed by the element around it.
- **Cattle on a card.** A card thumbnail that holds cattle to be collected with the revenues
  carries an ochre tag, the number beside the cattle head: in the middle of a god's or a
  specialist's card, and in the top left corner of a technology, clear of its price. The
  cattle on Ekwensu's plaque pay for rituals and are never collected, so they are a bone tag at
  the foot of his card, not an ochre one.
- **One card in full.** A card thumbnail in an empire's panel, god, specialist or technology,
  opens that card alone in a dialog on a phone and on a desk alike: the printed card at the
  width of the dialog, and under it a short table of plain rows. The first row says who holds the
  card; the rest give what is true of it now (its price, the cattle lying on it) and what it
  prints (its VR, what it needs, its tile, what it scores, its power). The tile row of a
  technology card shows the craftsman tile itself, at its shape on the map, beside the words.
  Nothing is drawn over the card art, and nothing in this dialog acts on the game.
- **Who holds a card.** Wherever a card names its holder, in this dialog and in the cards
  dialog, the name stands beside that empire's plaque, never a dot of the player's colour.
- **VR.** The victory requirement is written VR wherever a player reads it, as the cards print it.
  What a card or a first tile adds to it is written "VR +N", as the cards print it, in one oxblood
  badge: on the tray's tiles, beside the cost of the tile in hand, and beside the name of every
  god, specialist and craftsman in the cards list.
- **Waiting.** A player who is not to act sees who is, and the last thing that happened, where
  the action panel would be. The map shows no dots or rings but those of a plan. During the
  gifts the queue of plaques stays in that place for everyone, with who is to give and the last
  gift or pass under it.
- **A plan of raises.** Before a player's own turn of Religion and Culture they may ask what
  raising their monuments on that turn would cost: while they are to give, while others give,
  and while others take their turns. It is looked at and never sent. A line under the gift or
  waiting panel says so until a monument is pressed. A press on one of the player's monuments
  (any monument, for Yemoja's player) takes it into the plan and a second press takes it out.
  The plan's rituals are worked out together, as on that turn: no resource serves more often
  than it may across all of them, and the map travels as it will on the player's own turn
  (Eshu, Simbi). A player still to play this round plans for this round, where what has been
  used stays used. A player who has played plans for the round after, where every resource
  serves again; the panel is then headed "Plan for next round". They are the goods that lose the
  least cattle for good and then cost the least, whatever the player holds; Ekwensu's plaque
  is not counted.
    - _On the map:_ every planned ritual is drawn as a ritual in hand is: a bone frame and
      arrow on the monument, ochre lines to the craftsmen, bone lines and rings on the
      resources. Once a plan is begun the player's other monuments carry a dashed bone frame.
      A planned monument that is not raised carries a dashed oxblood frame and no lines.
    - _Leaving a part out:_ a press on a craftsman or resource the plan uses leaves it out, as
      when another player may take it first, and the plan is worked out again without it; it
      then carries the dashed oxblood mark of a part left out, and a second press brings it
      back. A part is left out of the whole plan, not of one ritual.
    - _The plan panel:_ "Plan for your turn", then a chip for each monument in the order
      pressed: the level it would reach, its goods as tiles, its cost. A monument that is not
      raised says why in place of the goods and costs nothing: not enough goods reach it; the
      monuments planned before it take what it needs; or, on a map with too many ways to count
      in the work allowed, that it was too much to work out. Under the chips one line gives
      the cost of the whole plan ("or less" when the search stopped early), what of it comes
      back in Revenues, and the cattle the player would have for it beside what it needs:
      what the gift in the stepper leaves, what the gifts so far leave, or what the player
      holds. A plan for next round only says what the player holds now, since revenues and
      gifts come before that turn. Clear plan puts the whole plan away.
    - _Lifetime:_ the plan stays as other players give and play, and is worked out again on
      each state. It is the plan for the player's next turn: it is gone once that turn begins,
      and a plan made after the player's turn is for the round after.
- **Player aid.** A round "?" button stands at the end of the header, after Undo and Redo, at
  every width and in every phase, so it keeps its place when Undo and Redo come and go. It opens
  a modal dialog with two cards. The first walks through the round as the published outline of
  play does, in our own words: the four phases in order, each with what happens in it, and under
  Religion and Culture the three things a turn may do with the conditions on each. The phase the
  game is in is marked by a filled number and a lighter band. The second card shows the monument
  levels with their victory points and what a ritual takes. The map draws no tables of its own:
  where it leaves corners bare (three and four players) they stay empty.
- **Distance from the VR.** Wherever an empire's score is shown, the figure that leads is how
  far its victory points are from its VR; the points and the VR themselves follow, smaller. An
  empire's panel says "−16" while short and "+2" once there, over "8 VP · VR 24", as the
  standings strip does.
- **Cattle to pay.** A cost carries a
  minus wherever it is given as a figure: a tray tile reads "−2 🐂", as do a specialist's
  button, the tile or water in hand, and each craftsman and specialist in the cards list. A
  monument, which costs nothing, reads "free".
- **Cattle bone, points ochre.** As in an empire's panel, where the cattle are bone and the
  points ochre, a cost in cattle is bone in the tray above the map (its tiles, the tile or
  water in hand, the player's specialists) and in the Technologies list, where what a tile
  scores follows it in ochre, "+1 VP".
- **Gods by name.** The Gods list is in alphabetical order, so a god is found by its name
  whichever set it comes from.
- **The price of a good.** A price is a dark tag with a bone figure and cow wherever it is
  shown off the map: in the corner of a technology card in an empire's panel, and beside each
  seller's name in the cards list. It is never bare ochre, which would read as a cost or as
  cattle held.
- **Cattle beside the distance.** Cattle in hand decide what an empire can do, so in an
  empire's panel they stand right after the distance from the VR at the same size, as
  "−16 VP 5 🐂": ochre for the distance, bone for the cattle, with "VP" and the cow small
  beside their figures so the two numbers are not read as one. The points and the VR run
  under the pair, against the panel's right edge. Income, cattle paid onto the empire's cards
  and its monuments keep the row below.
- **The god adored, by name.** The head of an empire's panel names the god it adores, "Adores
  Engai", on a line under the empire's name, so the god is known without telling its card from
  the thumbnail. An empire with no god has no such line.
- **Order of play in the making.** The empire panels and the phone's standings strip list the
  empires in the order of play. While the gifts are under way that is the order as far as it is
  settled: those still giving in the queue's order, then those who have passed, the first to
  pass last. A player who passes slides to that place at once, and the others close up, over
  about 0.4 s; with reduced motion they change places without moving. The motion is local
  layout settling (Svelte `animate:flip` on the keyed entries): nothing waits on it, and a step
  through history settles the same way. A position put back in silence, as when an exploration ends, is simply there: nothing slides. The queue of plaques in the gifts panel never
  reorders, because gifts are dealt along it in that order; a passer's plaque there dims and
  says which place it plays.
- **The gift's amount.** How much to give is set on one control, "− 5 +": less, the amount
  and more share one frame, and it stands beside the Give button, never inside it. The
  control, Give, "Give N to Aja" and Pass are all one height. The queue of plaques above them
  is centred in the panel when it does not fill it. A plaque shows its empire's name whole
  wherever there is room for it: wide, the name and note sit beside the art with the cattle at
  the end; too narrow for that (a phone, or many empires at a desktop table) the art, name,
  cattle and note stand one over another.
- **The Give button.** It reads as one phrase, "Give 6 | end with 4" and the cattle head: the
  gift, a rule, and the cattle the giver would hold once the plaques are paid out if no gift
  followed, that is what stays in hand, less Elegua's help from the stock, with what the gift
  and the gifts before it have laid on the plaques that pay them. The figure follows the amount
  chosen. "Give N to Aja" says the same for a gift that lays nothing on a plaque. The hint under
  the buttons gives the figure for passing when cattle already lie on the player's plaque:
  "You hold 6 cattle, 8 with your plaque".
- **Empire standings strip.** Under the action panel and above the map, at every width, one
  entry an empire in the order of play: the empire's plaque, the distance from the VR as −16 or
  +2, then points over VR, smaller, and cattle at the size of the distance; the player to act is
  outlined. On a desk it is one row
  beside the Empires panel, so the standings stay in view while History or Chat is open; on a
  phone, where the Empires tab is a swipe away, four or five empires drop the totals under the
  distance to fit.
- **A god in hand.** A god whose card asks for something as it is taken (Anyanwu: which
  monument rises) is in hand first, as a tile or a square is: the tray gives way to the card's
  name and its VR, and the monuments that may rise are framed like monuments a ritual could
  raise. One more
  press takes the card and does the rest in one action. Undo puts the card back while it is in
  hand. With a single monument to raise Anyanwu asks nothing and is taken at once.
- **Another player's levels.** A level Yemoja's player added to a monument is a disc of that
  player's colour in the stack; the level number is inked for the top disc. When her player's
  disc is the top one, the owner's colour stays as a band round its face, so the monument is
  never taken for hers: the owner's colour outside, hers inside. The empire panels still count
  the monument for its owner, and draw its disc the same way.
- **A ritual with Schism's gods.** The ritual panel is the same panel. Its title names the
  owner when the monument is another empire's. Each good lists what goes to its craftsmen and,
  with Ovia, what goes to her card. When Ekwensu's plaque may pay, his line under the goods
  holds a stepper for how much it pays: it opens at the most the rules allow, goes down a head
  a press to what the player cannot pay themselves (to none, with cattle enough), and each
  press is a step Undo takes back. The Raise button states what the player then pays. A ritual
  knife marks both its resources and draws a reach line to each.
- **Aja's gift.** While Aja's player may still lay a gift on her card this round, the gifts
  panel offers "Give N to Aja" beside the Give button, for the same amount.
- **Oya's monument.** After a raise, the Monument tile in the tray is open to Oya's player and
  the prompt says so; it is not put in hand without a press, because another raise is as
  likely.
- **A card at work.** Wherever a god's or a specialist's power changes the step in hand, the
  card's picture, as the empire panels show it, stands beside what it changes with the card's
  name and a few words on what it does there. Those words read as a sentence after the name, in
  the present tense ("Anansi prices each good at 1 cattle, saving 4"), because a ritual's notes
  show before it is made and the same words stand in its history line. A card's picture in the action panel or in a
  history line always means that card is at work; a card that changes nothing in the step is
  not shown. It is said once, at the place the change is read:
    - _A ritual:_ a row under the goods, one note for each god that changes what the ritual
      uses, costs, or where its cattle go, with the cattle saved or moved. Hub fees
      that go to Qamata's card are said by her note: each good's fee reads "to Qamata", and
      neither the line beside Raise nor the history adds "in hub fees".
    - _The turn's tray:_ beside the prompt, for what a card widens for the rest of the turn: a
      second monument, a monument after raising, monuments beside others, cattle of each
      craftsman's cost kept on the Builder's card, technologies at VR +1, other players'
      monuments to raise, and sites only a god of travel puts in reach, shown once a craftsman
      is chosen.
    - _Prices:_ Dziva's picture is on the Set prices button while the right to lower is hers,
      and her note heads the prices panel. Each good in the panel has its craftsman's picture
      before its name, as on the map and the cards.
    - _Gifts:_ Elegua's note states how much of the gift now chosen the common stock pays;
      the "Give N to Aja" button carries Aja's picture.
    - _History and the waiting line:_ a step is followed by the notes of the cards that shaped
      it, in the words the ritual or tray used; a card taken or a specialist paid leads its
      own line with its picture.
    - _Empire panels:_ a card with a note showing is outlined in ochre in its holder's panel,
      as is, for every player at the table, a specialist paid this turn.
- **A specialist's button.** In the turn's row a specialist the player holds is a button with
  its picture, name and price. While its tile is in hand, and from the moment it is paid until
  the turn ends, the button is lit like a chosen tool and never dimmed, whether or not it can
  be pressed again: Builder and Nomads stay lit for the turn they shape, the Shaman and the
  Rain Ceremony once their tile is laid. A paid specialist drops its price. The Herd, which
  may be paid three times, keeps its price while a use is left and counts them, "1 of 3"; its
  note beside the prompt adds up what was paid and what comes back with the revenues.
- **Engai's income.** In an empire's panel the income of Engai's player is the whole of it,
  followed by "(2 Engai)".
- **Craftsmen of the game.** The tray and the cards list show the Blacksmith only in a game
  that has Ogun among its gods; the tray keeps one row at any count of tiles.

## Coexistence and precedence

- **Reach frames and hub tags over the pieces.** The frames and tags of what a monument would
  reach are drawn after every piece and mark of the map, the tags last, so no monument, tile or
  used mark of the row above covers a tag. They never meet a ritual's or a plan's marks, which
  need no tool in hand.
- A tool and the raisable squares never show together: the squares need an empty hand. Choosing a
  tool while a ritual is in hand replaces the ritual. While a ritual is in hand the player's
  other raisable monuments are unmarked but still answer a press, which moves the ritual to
  the monument pressed; a press on the chosen monument puts the ritual down.
- **A second monument.** A player who has built a monument this turn and may build another
  (Obatala) has the Monument tool in hand again without a press: the tile is lit, the squares
  are marked, and the prompt offers the second monument or the end of the turn. This is derived
  from the turn and is no stage of the selection, so End turn, Take a card and the specialists
  stay drawn, Undo takes back the monument built, and a specialist's tool chosen by the player
  takes its place until it is put down.
- Sites and the placement in hand coexist: the dots stay under the ghost so the tile can be
  moved by pressing another.
- The Rain Ceremony's first square replaces its dots with the rings beside it, so only squares
  that finish the tile can be pressed.
- A ritual's outlines sit over the craftsman's ownership frame and do not replace it; the price
  disc stays readable.
- The history trace shows only in History View, where nothing is in hand and nothing can be
  pressed, so it never meets the other marks.
- Where the cards open as a dialog it is modal. Whatever is in hand stays in hand while the
  cards are looked at, in the dialog or the column, and taking a card that sets a tool replaces
  it.
- Undo always takes back the latest step: the tile's position, then the tool, or the latest
  press on a ritual, then the ritual. A press on a plan of raises is such a step: while the
  player is to give, Undo takes back the latest press of the plan or of the gift's stepper,
  whichever came last. With nothing in hand it takes back the last action sent. A plan's
  presses made before the last thing that happened are no longer the latest step: Undo passes
  them by, and they are changed by pressing again or by Clear plan.
- A plan of raises and a ritual in hand never show together: nothing is planned on the
  player's own turn of Religion and Culture, in History View, or once the game has ended.
  There is no Back or Cancel control for what is in hand; the one Cancel is in the question
  Restart turn asks. Redo stands directly after Undo and sends again
  the action the player's own Undo took back, one press an action; while either can be used
  both are drawn, the other disabled, so a second press on Undo never lands on Redo. Redo does
  not bring back a stage of what was in hand.
- **The turn ends by itself.** When an action leaves the player nothing more they may do in
  the turn (no card to take, no specialist that would still do something, no price to raise,
  nothing to build, place or raise; a Builder or Nomads that could only be paid for nothing
  does not keep it open), the game ends the turn in the same step and the next player is up; End turn is
  drawn only while something else is still possible. Undo takes back the action and the end of
  turn with it, and the turn is the player's again.
- **The Undo list.** Undo is one button with a list behind it. While nothing is in hand and
  Undo can reach more than one action, holding the button, a right press or the down arrow
  opens "Undo up to": the actions Undo can reach, the latest first, each told as the history
  tells it, with an End turn as "ended the turn". Pointing at one marks it and those above it,
  and the line under the list says how many it takes back; a press takes them back in one
  request, and they go to the Redo list. A plain press still takes back one. The list shows at
  most ten actions, lies under its button inside the screen, and closes on Escape, a press
  outside it, or when what Undo can reach changes.
- **The Redo list and Replay.** Redo is one button with a list behind it. While more than one
  action waits to be redone, holding the button, a right press or the down arrow opens "Redo up
  to": the undone actions in the order they were played, each told as the history tells it,
  without the player's name unless the steps are several players'. A press on one redoes up to and with it; the × beside one leaves
  it out, which turns the rest into a replay. Once the player plays something else in place
  of redoing, the button reads Replay and a plain press opens "Replay up to": what is still to
  be played again, each step tried against the game as it now stands, so it says what it would
  cost now. A step the game no longer accepts reads "Not possible now" and cannot be pressed;
  a step before the first one the game accepts is not listed. × removes a step and Clear the
  list removes them all. The list lies under its button, inside the screen, and closes on
  Escape or a press outside it.
- **Restart turn.** In Religion and Culture, once the turn has more than one action that Undo
  can reach, Restart turn stands before Undo: the words on a wide screen, a turning arrow on a
  phone. It is not drawn for a single action, which Undo takes back, nor when Undo cannot
  reach the start of the turn. A press asks first, under the button: whose turn, how many
  actions it takes back, and that Redo brings them back; Cancel or a press outside leaves the
  turn as it is. Confirmed, it is one request that takes back the turn's first action and all
  after it, and the actions go to the Redo list like any undone.
- **Where these are drawn.** The lists and the question are `UndoList`, `ReplayList` and
  `RestartTurnConfirm` of `@tabletop/frontend-components`, shared with other titles. The header
  gives the lists each step's line and the question its words; `app.css` gives them the table's
  colours and display face through the `--header-popover-*` properties.

## Shared visual state

The staged selection on the session, in the stages tool, subject, site, picks:

- **Meaning:** what the player has in hand before an action is sent: the tool; the craftsman
  type or the monument to raise; where a tile is about to go; and the presses made on a ritual's
  craftsmen and resources, in order. During the gifts the picks hold the amount the stepper
  was last set to, so Undo takes the stepper back a press at a time and the amount returns to
  the least gift once a gift or a pass is sent.
- **Producers:** the tool tray and the specialists' buttons in the action panel, the cards
  dialog, and presses on the map. **Consumers:** the map's marks, the action panel's tile or square in hand, the ritual panel
  and the tray's lit tile.
- **Drives:** the marks listed above and which panel the action area shows. It never changes
  the game state by itself.
- **Lifetime:** cleared when its action is sent, when the same tool or monument is pressed
  again, and by Undo a stage at a time. The Craftsman and Raise tools are set with their
  subject, so one Undo clears both, and a tool without its subject reads as no tool.
- **Validity:** every derived mark is recomputed from the game state, so a selection that no
  longer fits (the site was taken, the ritual became unaffordable) simply offers nothing and
  its button stays disabled. It is ignored in History View and for a player who is not to act,
  and is not restored by replay.

The plan of raises on the session, one stage of presses:

- **Meaning:** the monuments the player has taken into the plan, in order, and the parts left
  out of it. Each press is one entry: a monument's press takes it in or out, a part's leaves
  it out or brings it back.
- **Producers:** presses on the map while a plan may be made, and Clear plan. **Consumers:**
  the map's marks and the plan panel, through the one `raisePlan` derivation.
- **Lifetime:** it is not a step of an action, so a new state does not clear it. It carries
  the player and the turn it is for, and reads as empty for any other. Undo takes back the
  presses made since the last state arrived, one at a time, in one order with the gift
  stepper's.
- **Validity:** worked out again from each game state. A monument that may no longer be raised
  drops out; a part left out that no ritual would use changes nothing.

`cardsOpen` on the session:

- **Meaning:** the cards dialog is showing, on a table with no cards column. **Producers:** the
  header and the action panel, through `showCards()`. **Consumer:** the dialog.
- **Lifetime:** cleared by Close, Escape, a press outside the dialog, and by taking a card.

`aidOpen` on the session:

- **Meaning:** the player aid dialog is showing. **Producer:** the header's "?" button.
  **Consumer:** the dialog, which reads the round and phase from the game state on screen.
- **Lifetime:** cleared by Close, Escape and a press outside the dialog. It holds nothing of
  the game or of what is in hand, which stays in hand while the aid is read.

`historyMap` on the session:

- **Meaning:** the map of one past step is showing in its dialog. **Producer:** a history line
  whose step changed the map. **Consumer:** the dialog, which draws the state rebuilt for that
  step and the pieces the step touched.
- **Lifetime:** cleared by Close, Escape and a press outside the dialog, and dropped as soon as
  the state on the table changes, so it never shows beside a newer game. It sends nothing and
  holds nothing of what is in hand.
- **Traced good:** `historyMap.traced` is the good of a ritual whose way the dialog draws.
  **Producer:** the goods listed in the dialog. **Consumer:** the dialog's map. It lives and
  dies with `historyMap`, so a map opened anew traces nothing.

`cardsColumn` on the session:

- **Meaning:** how the table shows its cards column and returns to the map; unset while the
  cards open as a dialog. **Producer:** the table, while the column is laid out. **Consumers:**
  `showCards()` and the taking of a card. It holds no game or selection state.

`shownCard` on the session:

- **Meaning:** the one card shown in full. **Producers:** the card thumbnails of the empire
  panels and the sellers named in the cards list. **Consumer:** the card dialog, which reads everything it says from the game state on
  screen, so it follows a step through history.
- **Lifetime:** cleared by Close, Escape and a press outside the dialog.

`explainedTile` in the turn's tray:

- **Meaning:** the blocked tile of the tray the player last pressed, whose reason takes the
  place of the prompt ("All three potter tiles are on the map.", "No square is free for a monument").
  Tiles that cannot be used are dimmed; they still take a press, which only explains.
- **Producer and consumer:** the tray; it sends nothing and marks nothing on the map.
- **Lifetime:** until the game state on screen changes or a tool is taken up or put down.

### The step being shown (`BoardAnimator`)

- **Meaning:** the state whose pieces the map draws while a step's pieces are landing
  (`pieces`), and whether a step is being shown (`presenting`).
- **Producer:** the board's animator, from the session's state-change steps; it tweens the
  pieces' own groups and writes no state while they move.
- **Drives:** every piece layer of the map reads `pieces`; while `presenting`, the tile and the
  square in hand are not drawn, as they lie over the site the piece lands on, and neither are
  the fill of the square under the mouse and what a monument there would reach.
- **Lifetime:** `pieces` runs ahead of the session's state from the start of a step that lays
  pieces until that state arrives, and follows the session's at all other times; `presenting`
  ends as the step's motion does. Both are dropped with the board.

## Render ownership

- The board is one SVG and owns every mark on the map. Nothing but the board's own controls
  lies over it: what a placement still needs is asked in the action panel, which owns no state.
- Press targets are one transparent layer on top of the SVG, a square each, so a press lands the
  same whether a tile, a monument or a route is drawn over the square. Routes, rings and
  outlines take no pointer input.
- The plan a ritual draws and the plan the panel lists are one derivation on the session; the
  map and the panel never work out goods of their own. The same holds for a plan of raises.

## Verification scenarios

Automated in `tests/table.spec.ts` and `tests/phone.spec.ts` unless marked manual.

- First monuments: a marked start takes one press; Undo takes it back; Redo plays it again.
- Mid game: place two potters and a vessel maker; Restart turn asks, Cancel changes nothing,
  and confirmed it takes all three back. A potter placed elsewhere turns Redo into Replay,
  which lists the second potter and the vessel maker; pressing the last plays both.
- Mid game: after Restart turn, the down arrow on Redo lists the three; × on the second leaves
  a replay of the other two.
- Phone: Restart turn is a sign no wider than a button of the header, and its question and
  the Redo list lie inside the screen.
- Mid game: choose a craftsman, press a dotted square, the ghost shows and the panel asks for a price; Undo walks
  back the site, then the tool, without sending anything.
- Mid game: press a marked monument, the routes and the panel show the same goods; press one of
  the ritual's craftsmen that it can do without, the plan changes and the craftsman is marked
  left out; Undo brings the first plan back; Raise sends it.
- Late game: a dozen presses on dashed marks and on parts in use each bring the part in or
  leave it out, and Raise stays offered after every one.
- First turn: with Obatala taken and one monument built, the Monument tile is lit and the
  squares are marked without a press; End turn is still drawn; Undo with nothing staged takes
  back the first. A press builds the second and the turn passes on without End turn; Undo
  brings the turn back with End turn drawn.
- Mid game: after a craftsman is placed the Nomads can still be taken and paid, and the turn
  may end with no monument built.
- Mid game: place two potters and a vessel maker; holding Undo opens "Undo up to" and it stays
  open on release; pointing at the second line reads "Takes back 2 actions."; a press leaves
  one potter placed.
- Mid game: take the Shaman from the cards column; a pressed square brings the
  resources to the panel, and one choice lays the tile.
- Mid game: with a potter in hand the clay it reaches is framed, and a second press on the same
  square turns the tile.
- Mid game and phone: with a tile in hand, every marked square that could be pressed before can
  still be pressed, the map has not moved, and a press on another square moves the tile.
- Two players: take the Rain Ceremony; after the first square only the squares beside it can be
  pressed, and one more press lays the water.
- Mid game: Set prices opens the price panel, each good shown by its craftsman's picture beside
  its name and a slide of three stops; the block slides to the stop pressed, a lower price is
  dimmed and cannot be chosen, Confirm prices sends it.
- Late game: with the Monument tile in hand, the mouse over the top left square fills it and
  frames the vessel maker ("1 hub"), the sculptor ("4 hubs") and the ivory carver ("7 hubs"),
  and neither potter nor wood carver; over 11,5 the vessel maker is framed with no tag. Mid
  game, over 3,3: the tags of the one-square-wide wood carvers lie across their top edges.
- First monuments: the marked square under the mouse is filled.
- God shadipinyi: give 4 and let the others pass; the Plaques line of the last pass shows
  Shadipinyi's plaque with its own cattle after Amina's plaque.
- Late game: in History View, a step whose last action is an end of turn fills one line of the
  list; a raise is outlined on its monument and on every craftsman and resource it used.
- First monuments, with motion: a monument built is lowered onto its square and comes to rest; Undo
  fades it out.
- First gifts: the Give button says what the giver would end with, and the figure is what they
  hold with their plaque once the gift is dealt. A pass moves the passer to their place in the
  empire panels at once.
- Manual, phone: with a finger on the map the zoom controls are not drawn and return as it
  lifts; a press that starts on a control still presses it.
- Three players: the "?" button opens the player aid with the round's steps described and the
  current phase marked; Close returns to the table with nothing changed.
- Mid game, Non-active view: the waiting panel names the player to act and only the player's
  own monuments can be pressed.
- Gifts under way: two monuments pressed are planned together for 13 cattle, more than either
  alone, with a line to a craftsman for each good; the vessel maker pressed is left out and
  one monument says not enough goods reach it. Undo takes back the left-out part, then the
  gift stepper's press made before it, then the monuments, and no action is sent.
- Gifts under way, Non-active view: a plan of two monuments is still there once the gifts have
  ended and the first turn has begun, at the same cost; Clear plan puts it away.
- Late game, Non-active view: every monument pressed; one that is not raised is a dashed chip
  with its reason, costs nothing, and carries a dashed oxblood frame on the map.
- Phone, Gifts under way: the plan panel stays inside the column and the map keeps half the
  screen.
- Late game, History tab: press a "Raised to level" line; the map of that step opens with the
  monument, its craftsmen and its resources outlined and the rest dimmed; the table has not
  moved. Press a gift's line: nothing happens.
- Late game, History tab: the map of a "Raised to level 3" step lists its goods; pressing one
  draws its lines and outlines only its pieces, pressing another moves to that one, pressing
  it again clears the lines, and a map opened anew traces nothing. A monument built lists no
  goods.
- Late game: step back through the history; each step is outlined on the map, the action area
  gives its line, and nothing can be pressed.
- Phone: the cards column is off screen until Take a card brings it; taking the Shaman brings
  the map back with its tool in hand.
- Game end: the end panel says who wins, beside their plaque, and gives each empire's margin.
- Phone: the table fits the column, the tray stays on one row, and a tap raises a first
  monument.
- Manual: with a placement in hand, zoom the board and enter full screen; the ghost stays put
  and the panel still asks for its price.
- Schism anyanwu: take Anyanwu; both monuments are framed and nothing is sent; Undo puts the card
  back; taken again, one press on a monument takes the god and raises it to level 3.
- Schism ogun: take Ogun; one press takes the card, with no price on it, and the Blacksmith tile
  opens. The first Blacksmith placed asks for the price.
- Schism blacksmith: the ritual marks two resources and Raise uses both up.
- Schism ekwensu: the ritual reads "Raise for 0 cattle" with the plaque's share beside it.
- Schism aja: "Give N to Aja" lays the gift on the card and no plaque gains.
- Schism yemoja: Amina's monument is raised by Shaka; its top disc is Shaka's colour.
- Schism oya: after a raise the Monument tile is open; one monument is built and, with nothing
  left, the turn ends.
- God anansi (`tests/powers.spec.ts`): Anansi's card has no outline; press the monument and his
  note under the goods says what he saves and his card is outlined; raise, and the history line
  carries the same note.
- Specialist builder: no note before the Builder is paid; after, the note stands beside the
  prompt and the Builder's card is outlined.
- God obatala: no note before the first monument; with the second in hand Obatala's note stands
  beside the prompt.
- God elegua: Elegua's note follows the gift chosen, 1 of 1 and 2 of 2.
- Specialist herd: the Herd's button is plain; one press lights it, counts "1 of 3" and puts the
  Herd's note beside the prompt; after the third it is lit, disabled, and the note reads 6 paid,
  9 to come back.

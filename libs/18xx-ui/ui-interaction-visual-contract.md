# Tile library visual contract

The lasting tile/map components own artwork, catalog inspection, and navigation.
Game hosts supply state and own gameplay authorization. The separate finance
example modules compose these components with a Game Session for prototype play.

## Visual intents

- **Browse:** search and color/track/stop filters determine the visible catalog.
  Matching definitions retain their full identity, including same-number variants.
- **Inspect:** choosing a card marks that card and displays its enlarged tile,
  identity, labels, values, token capacity, and explicit track segments. Pointer,
  touch, Enter, and Space use the same native button interaction.
- **Rotate:** clockwise/counterclockwise controls change the inspected orientation
  by one sixth-turn. The inspection reports degrees and rotated edge numbers.
- **Change presentation:** orientation and style controls affect all tile views in
  that viewer. They preserve definition, rotation, and highlighted path identity.
- **Inspect a segment:** a segment button toggles emphasis on precisely that path.
  Every path has a separate button, including paths that cross visually.
- **Choose for a host:** an optional Use tile button emits the definition ID and
  rotation. Browsing, automatic initial inspection, rotation, and highlighting
  never emit this event. The host decides whether to stage a game interaction.

## Coexistence and precedence

Inspection chrome surrounds the card and does not recolor the tile. Path emphasis
coexists with card inspection, style, and rotation. It draws over normal track and
under stops/annotations. Selecting a different tile resets rotation and path
emphasis. Reset returns to rotation zero and clears segment emphasis.

Changing the filtered collection resets inspection to the first visible tile at
rotation zero, with no segment emphasis. An empty result shows an empty state and
offers Clear filters. No hidden selection can be emitted. Each viewer instance
owns independent browsing state.

## Shared visual state

The viewer owns inspection (definition ID, rotation, optional path ID), filters,
orientation, and appearance. The renderer consumes those values and owns none of
their lifecycle. Inspection is valid only within the current filtered definitions.
Its writable derived default is replaced when that collection changes. Mounting
a new viewer starts a fresh local inspection; presentation is not persisted.

The renderer's supplied highlighted path IDs refer to the unrotated definition's
stable path IDs. Layout hints adjust only visual positions/controls. They cannot
add paths, merge cities, or alter token capacity. The caller must supply a matching
face and drawing when using the lower-level SVG artwork component.

There is no library Back/Undo interaction. Live View, History View, replay, and
restoration remain host concerns: a game host supplies the intended face and
presentation inputs for the state it is showing. The library commits no Actions.

## Render ownership

Artwork owns the hex background, track, stops, token spaces, revenue, and city labels.
It also renders the port symbol and a rectangular badge for a face's upgrade cost.
That cost belongs to the current face; terrain and persistent rights remain map facts.
Tile identifiers appear in viewer metadata and accessible names, not on the tile.
Geometry comes from the shared model and Common hex
geometry in a radius-50 coordinate space. Text remains upright in both hex
orientations and all rotations. Appearance changes styling, not drawing topology.
Circular revenue markers choose among the six corners, avoiding track and other
content. Cities with three or more slots move their revenue farther toward the
corner for clearance in both orientations. The separate-city specimen supplies
revenue overrides at 0° and 180° in flat-top views and throughout pointy-top
rotation to keep each value associated with its city. Labels yield to revenues.
Ordinary edge-to-edge tracks are circular arcs, or straight lines for opposite
edges. Towns split the same geometry at their stop without changing its curvature.
Through-town positions can move along that curve, as on #56. Central junction
towns use larger round dots; Classic through-towns use bars. A town on a hex whose
marker art rings its towns (1832's medium cities) stays a round dot inside the ring on
every tile laid there, as the printed map shows it. Independent two-town
tiles preserve distinct node/path identities.
All track borders render beneath all track strokes, so borders cannot cut through
the black track at junctions or crossings. Where two tracks cross without sharing an
end, the later one bridges the earlier: it is redrawn over the crossing with its border,
which breaks the track beneath, and a shallow crossing gets a longer break. Stops on
crossing tracks sit out toward their edges, clear of the crossing (#68).

Hosts can compose a track-overlay snippet after track and before stops, and an
overlay snippet after stops and before annotations. Both receive the same drawing,
including rotated path/node/slot coordinates. Hosts own route overlays, tokens,
location names, and associated input handling; catalog definitions remain immutable.
The library's annotations do not intercept pointer input. A whole-tile SVG exposes
an accessible name; the group artwork relies on its containing SVG/host for naming.
Optional inventory counts appear beside cards and in inspection details. The host
supplies counts; filtering, rotating, and browsing never consume or return pieces.
This shared package has no game dependencies or imports; title UIs supply their sets.

## Verification scenarios

Browser tests exercise same-number search/inspection, rotation/reset, segment
emphasis, style changes preserving geometry, empty results, label clearance from
stops and revenues, and mobile keyboard interaction
without horizontal overflow. The specimen page exercises each tile in all six rotations, both orientations, and
both styles, plus caller-owned route/token/location overlays and 64/110/180-pixel
views. Geometry tests verify logical endpoints, slot capacity, continuous town
curves, circular radii and tangents, crossing/junction distinction, city/revenue
association, and explicit layout hints.
Inventory tests verify physical-piece conservation, paired faces, return/retirement,
title isolation, and serialized state. Browser tests verify full title counts,
beginner extras, port rendering, preprinted tiles, and replacement examples.

Visual review covers labeled T/X/CX cities, the two #611 definitions, crossings,
multiple independent cities, staged revenue, and enlarged/mobile views. The
standalone development host renders on the client so it does not expose controls
before event handlers are attached.

## Map inspection and navigation

### Visual intents

Selecting a map hex outlines it and shows its map facts in inspection. Selecting
an internal path also highlights precisely that segment; selecting a station slot
outlines that space. Nodes without station slots are selectable as stops. Pointer,
touch activation, Enter, and Space emit the same stable semantic selection.
Keyboard focus has a visible outline before activation.

Fit, pan, zoom, full screen, and focus-on-selection change only the viewport.
Changing appearance preserves the current selection. The development host's
Show sample tile, token & route switch replaces its displayed inventory and overlays; choosing
a different map replaces the whole scene. Neither operation is a game Action.

A company token on the map fills its city slot's circle. A placed station takes its
look from the first of these that applies: the map view's `neutralStation` for a
neutral station, its `closedCompanyStation` for a station of a closed company (1828's
blocking stations), its `stateStations` for the companies the state singles out (1860's
bankrupt companies' bases, face down), the shared-station look of the access the station
carries, then the company's own. A closed or singled-out company's token anywhere off the map
keeps the company's look.
A reserved city slot without a token shows the reserving company's token in its own
colours at reduced opacity, titled "Reserved for [company]"; without a company appearance it
falls back to the company id as small text. Where the view sets `greyNonHomeReservations`
(1846), a reservation that is not the company's printed home, nor a previewed placement, shows
its token in greyscale at full opacity instead. A player whose Display panel sets Reservations
to Initials (`reservationStyle`, every 18xx title) sees each reservation as the company's label
in black in the free slot, still titled "Reserved for [company]", in place of the faded or
greyed token, faded where the token would be greyed; placement previews and solid blocked homes
keep their tokens. A view's `unreservedHomes` (1862, whose homes any company may build in) shows
the same faded token or initials in a free space of each such home, titled "Home of [company]";
it holds no space, and a home city without a free space shows none. Historical maps show both.
Track into an offboard ends in a short
filled spike from the hex edge, pointing inward, and the offboard draws no stop of its
own. A town or junction whose every track the layout prints as a spike or pier draws no
marker either, and stays a stop that can be selected; a route started at such a town shows
its start ring at the stop, the same size however many tracks reach it. A marker whose art is a local line shows its label beside two linked circles while
the hex has no tile, drawn above track with a halo in the hex's colour. It sits near
the foot of the hex, or, when its art is `above`, just over the hex's stops: above a
name curved over a city, below a straight name printed across the top, or above the
terrain cost of a hex without stops. 1830 marks its private-blocked hexes this way,
all above; 1889's Takamatsu marker is above.

A map view may nudge a location's name from its usual place at the top of the hex
(`nameOffsets`), keeping its type; `namePositions` instead sets the baseline outright
and wins where both are given. `terrainSymbolsBelow` stands a printed hex's terrain
symbols under the cost where the row is too wide (1828's Newark); once a tile is laid
the tile's own clear space decides. Hexside borders draw 3 wide, and impassable ones 5,
unless the view's `borderWidths` says otherwise.

A map view may name each city of a hex (`cityNames`, 1830's OO and New York hexes):
each name curves over its own city's drawn centre, turned off the hex's other cities
and the names already placed, and replaces the hex's single name. A lone city's curved
name follows the city's drawn centre, so an off-centre city (1830's Altoona) is wrapped
by its name. A map view may instead curve a lone city's name under the city, reading
along its foot (`namesBelow`), where track leaves over its top: TOP's Souris and
Wellington, 1846's Huntington, 1832's New Orleans. Styles that print names straight
across the top keep them there. `nameClearances` sets how
far a curved name stands from its city's middle where track passes just outside the
station: 1828's Altoona, whose name runs under the through track bowing below it.

A map view's joined edges draw no outline, in the hex artwork or the map's outline
layer, so neighbouring hexes read as one area (1830's Canada and Gulf). A tile layout
may hide a revenue value that another hex of the area already shows. Each hex stays
separately selectable. A hex printed half in each of two areas (1862's A8, the Midlands
and The West) is split by a line from corner to corner, each half joined to its own
area's neighbours, so every area reads as one block; showing a route highlights only the
side of a split hex the route reaches and the hexes joined to it.
A further choice at a chosen hex (`MapLocationChoice.followUp`) is a small panel of
worded options beside the hex, unless every option is a tile: then the options arc
around the hex as track tiles do while laying track, each drawn as the hex would look.
Tapping one moves it over the hex; tapping the hex moves on to the next option; ✓
takes the one shown and ✗ cancels, with the same controls as laying track. The option
shown is a staged choice, so Undo takes it back before the hex. 1862 offers a small
station's lines this way, each tile with the station on its line.

A lay the title asks for outside a company's track step (`titleTrackLay` on the session, as
1860's home tile as a company floats in a stock round) is offered on the map exactly as track
laying is: the title's construction says which hexes and tiles, the tiles arc round the chosen
hex, rotate and confirm, and the confirmed lay is the title's own Action. It exists only while
the player may make it; its staging is the shared track selection, so Undo backs it out as any
lay's. A halt (a town node marked `halt`) prints as a grey stop outlined in ink; where its
layout gives a `haltSymbol`, the sign stands in a value badge in place of a value, and a halt
prints no value otherwise. A train a company runs without owning it, as 1860's insolvent
companies lease the bank's smallest, carries a "leased" tag in the run panel. The price
field for a company's purchase, whether a train, a private, a company or a station token, takes
the steps and bounds of the transfer rules' price range, as 1860's multiples of £10, and its
maximum is never more than the company can fund, so the field's arrows stop there.

A town on through track without a set position stands at its line's middle, unless
other track on the tile runs within 12 units of that point, as where an 1862 small
station joins a line that crosses another; it then moves along its own line to the
nearest point clear of other track by 18, about its marker's length. No printed tile in
any title moves.
An off-board name style may add word spacing (`OffboardNameStyle.wordSpacing`, in ems)
where the label face's narrow space runs words together; 1862 prints each off-board
area's name once in larger type, above its values, clear of its track, ports in dark
blue, and London's name and values together beside its station spaces.

A four-space city may swing its lower spaces out from under its upper ones
(`TileLayout.slotSpreads`), opening the square into an upside-down V whose band leaves
the bottom open: 1862's London spaces reach toward the London hexes either side, its
hex drawn after them so the spaces stay on top.

### Coexistence and precedence

Slot and stop hit targets take precedence over tracks beneath them; track targets
take precedence over the containing hex. Transparent hit targets travel with the
artwork. A selected path's emphasis draws above a route highlight on that path;
both draw beneath stops and tokens. Hex selection coexists with all overlays. Hex outlines and terrain borders render
after every tile; selection and keyboard-focus outlines render above those layers.
These layers never intercept input, and neighboring tiles cannot cover an outline.
Names and annotations do not intercept pointer input. Markings have their own
reserved annotation space, while explicit tile layouts retain placement authority.

### Shared visual state

The host owns manual local inspection and supplies it to the scene and inspector.
The scene tracks keyboard focus locally for its top outline layer, clearing it on
blur or scene replacement.
The development host clears inspection when the map or prepared position changes;
style and viewport changes preserve it. Selection is valid only for a location,
path, stop, or slot in the current drawing. Tokens and routes are supplied position
data, independent of inspection. Viewport state belongs to `ScalingWrapper`; a new
map mounts a fresh wrapper and starts fitted. No map-view state is serialized.

There is no Action Selection, Back, Undo, replay, or history lifecycle in this viewer.
Future Game Session consumers must supply the intended visible position and own
selection invalidation at their session boundaries. The shared scene renders the
supplied position without initiating actions or inferring live/history mode.

### Render ownership

The map composes immutable geography with current tile drawings. The tile renderer
owns the underlying track/stops/revenues; the map owns location names, terrain,
future labels, persistent markers, borders, route highlights, tokens, and hit targets.
Map artwork labels named locations only; coordinates remain in inspection and
accessible names.
Reservation labels use supplied current reservations; omitted inputs derive printed
home annotations from the current map. An explicit empty list suppresses them.
Empty first station spaces contain the label; occupied spaces show it below the
token. Inspection lists both the placed station and any reservation. Active
reservation rules remain the host's responsibility. Terrain shows an icon per
kind beside its cost; a cost with no kind, such as 1889's Kotohira and Kouchi,
shows the cost alone. Covered terrain is
hidden on the board and retained in inspection. Zero fixed revenues are hidden
on the map, but remain available in inspection. Tile numbers stay outside artwork.

All geometry and overlays share one SVG and wrapper transform. The renderer's
natural hex size determines content dimensions; fit and focus must use those same
dimensions. Physical artwork and alignment are not part of the boardless view.

### Verification scenarios

Automated checks select edge stations and internal slots by keyboard and pointer,
then focus, zoom, pan, refocus, and fit at desktop/mobile widths. Inspection and
prepared token/route identity survive those viewport changes. Switching maps
checks complete location counts; inspecting geography checks private markers,
future labels, untokenable cities, and combined terrain costs. Unit checks verify
both orientations, adjacent border alignment, immutable map facts after replacement,
and rejection of invalid overlay targets or multiple tokens in one slot.

Manual review covers both complete maps at fit, enlarged Kouchi's track/label/cost
layout, and narrow-screen navigation. The surrounding controls remain prototype
presentation; the tile/map geometry and semantic hit-target contract are shared
library assets.

## Finance inspection

### Visible intents

Portfolios show cash, certificate pools, share units, effective certificate-limit
weights, and private ownership. Company details identify the President and
Controlling Owner. Title-specific numbered-share explanations remain visible.

The prepared stock turn supports purchasing, selling, company starts, and finishing. A manual
purchase selection replaces the choices with the price, payer contributions, and
any presidency exchange. A sale selection shows quantities, total proceeds,
resulting market prices, and presidency exchanges. Additional companies may join
the sale; ordered blocks determine marker arrival order. Buttons move a block
earlier or later or remove it. Native buttons support pointer, keyboard, and touch.

The shared stock market displays each distinct space and its committed marker
stack, top to bottom. Its scroll area is keyboard focusable and contained at
mobile widths. Market order is listed beneath it. Equal prices retain separate
spaces and stack identities. Previewing a trade does not move markers. A title's
own market markers (`marketMarkers`, such as 18RoyalGorge's debt marker) hang as
flat tabs, rounded at the bottom, under their space below the market, clear of the
companies' stacks; they never enter market order or any rule. A title may draw
companies waiting beside the market rather than on it (`waitingCompanies`, such as
1860's started companies that have not floated): each waits in a row above or below
the market, on the side nearer its space, under or over that space's column, stacked
in one column with the first to arrive on top. The title chooses the sides with a row,
kept whether or not anyone waits there, and the label the row shows at its start while
a company waits on it. A waiting token's name says the label and the price. Waiting
companies leave their space's stack and hover expansion; when one enters the market,
its token moves from the row onto its space as any market move does. A title's board
market area includes the rows, so they never draw the market smaller.

### Coexistence and precedence

Only one manual purchase, sale, or company-start selection exists at a time. A sale may contain
several ordered company blocks. Back cancels an entire purchase or sale selection;
company starts unwind the stages described below. Undo
clears a manual selection first, otherwise it undoes committed history, including
Finish turn. There are no automatic selections. While processing or in History
View, selections do not render and trade controls are unavailable.

Finishing requires no pending selection and compliance with the stock limits.
Over-limit states display a sale requirement. Title rules determine available
purchases and sales, including sale-before/after-purchase restrictions. The example
stops after Finish turn; Undo restores that turn.

### Shared visual state

The Game Session owns manual selection and derives eligibility and preview results
from Displayed Game State. Selection is hidden during visible-state updates and
cleared before new state is published. It drives previews only. Title switching,
reload, and state replacement discard selection; saved trades and their history
survive reload. History View is read-only; the example exposes Undo but no history
navigation controls. Portfolio counts and market positions follow the displayed
state when it changes, without local mutation or replay effects.

### Render ownership

The shared trading panel renders choices, confirmation, and committed trade history. The
ownership spreadsheet and live company cards offer the same purchases and sales as shortcuts (see
Ownership spreadsheet and Company card trades).
The market renders spaces and marker stacks. The inspector arranges owner portfolios
and management details; its certificate-weight input comes from the title's stock
rules, so market exemptions affect both legality and displayed counts. The Game
Session creates all actions. The host supplies title choice and session lifetime,
preserving earlier fixture versions. These are prototype trading layouts.

### Verification scenarios

Automated desktop/mobile browser checks select, cancel, confirm, reload, and undo
Union Bank purchases, with 40 paid by Union Bank and 52 by Alex. Reserved purchases
are disabled. 1889 distinguishes IPO par from Market pricing.

Sale checks select two Mainline shares, preview 184 and an Alex-to-Blair presidency
exchange, cancel without mutation, then confirm. Mainline enters the 86 space below
Souris; Alex receives 184. Reload restores the sale. A Souris purchase and Finish
turn then undo in reverse order, restoring cash, presidency, certificates, and
market position. 1889 checks an Iyo purchase that changes president and a subsequent
Awa sale; both undo exactly. Engine tests cover multi-company arrival order, market
exemptions, rejection, and processed replay. Screens have no page errors or document
horizontal overflow.

### Company formation and flotation

Starting companies adds a third exclusive manual selection alongside purchases
and sales. Selecting a company/buyer opens its starting-price choices; selecting a
price opens the payment confirmation. These use Common's staged selection helpers.
Back from confirmation clears the price; Back from price choice clears the company.
Undo clears the entire manual selection before committed history. Neither stage
auto-selects. Processing, History View, state publication, and disposal use the
same visibility/lifetime rules as other stock selections.

A purchase preview identifies flotation and initial capital when it reaches the
threshold. Confirmation records the purchase and its automatic FloatCompany action.
One gameplay Undo reverses the triggering purchase and its system consequences.
History records the start or flotation and payments. Company details show separate
started/funded/floated/operated facts and reserved or placed home locations.

The harness selects Share trading, Starting companies, or Flotation. Each has its
own persisted example; switching disposes the session and discards selections. Reload
restores committed state. These controls select examples, not game-rule actions.
Desktop/mobile checks cover both Back stages, confirmation, reload, position/title
switching, market/cash/ownership results and complete Undo of flotation.

### Full stock-round prototype

The session's existing FinishStockTurn method advances to the next player. The
control reads Pass before a stock action and Finish turn afterwards; it stays
disabled while a manual choice is open. StockRoundStatus renders the active player,
turn order, and either TOP pass order or 1889 consecutive passes. A committed
purchase/start/sale updates that status through runtime processing.

The stock menu choices and the spreadsheet period choices render as equal-width
segmented pill controls whose selected thumb slides between segments. The thumb
position derives from the selected index alone; it is local presentation, owns no
selection, and nothing waits on it. With no stock menu open the thumb is absent
and fades in at its segment. The turn-ending control stays a separate solid
button. Reduced-motion removes the slide.

The final pass automatically completes the round, adjusts sold-out markers,
updates player priority, and starts the operating set. The terminal prototype
shows the first operating order, controlling owners, fixed set length, and next
stock-round order. It advances to the first company’s track step; later operating steps remain deferred. History includes passes,
turn finishes, round completion, market movements, and operating-set start.

Undo across an ordinary turn finish returns control to the previous player. Undo
after completion reverses the final pass and both system actions together. No new
UI effects initiate actions. Reload restores the same stage and facts. Fixture
version 13 preserves previous example versions. Desktop checks cover these flows;
mobile refinement is deferred because this finance UI will be replaced.

Saved example selection requires successful canonical loading, not just a matching
fixture name. The harness preserves incompatible saves and tries another matching
save, creating a fresh example when none is compatible. Unrelated loading errors
still surface. A browser regression seeds the old stock-state shape under the
current fixture name, verifies recovery, and checks that the old data remains
unchanged and subsequent reloads reuse the new example.

### Standing instructions

During an open stock round a compact one-line row in the instruction bar, pinned to the
bottom of the current action region, is visible to every seated player whose valid actions
include SetStockInstruction, regardless
of whose turn it is. In local hotseat play outside the developer harness the row is hidden unless the
client is viewing as a non-active player, where it declares for that player. The instruction bar
sits beneath the stock action body on the player's turn and beneath the read-only position
panel off-turn; it renders exactly once in either position, under one top rule, sharing its line with
the Autorun row (see Run instructions). The prototype
trading panel embeds the same bar. Its left edge is an Autopass / Autobuy sliding toggle in
the same style as the Buy / Sell strip. Selecting Autopass shows an inline
Enable button. Selecting Autobuy extends the same line, wrapping only when the pane is narrow,
with a chevron and a bordered tray that reads as one clause: a single company
token that opens a popover list of companies and shows a "?" until one is
chosen, then "from" and a preferred pool segment listing only pools the title's
purchase rules let the player buy from and where current cash and the ownership
ceiling leave the player able to buy at least one share, all of one certificate size
(or the pool's name when
only one pool qualifies), "until" and a Float / I own goal segment with a
share stepper bounded to one more than the player holds up to the smaller of
the ordinary ownership ceiling and what the player could buy by spending
current cash on the preferred pool while it holds shares, or otherwise on the
cheapest other pool, at each share's own price, and a "then pass" switch, off until the
player turns it on. Pool and
goal segments are sliding toggles whose thumb sizes to the selected segment.
The then-pass switch shares the board Auto zoom switch's track, green when on.
The tray's corners round fully on one line and soften when it wraps. A green Enable follows the tray and
stays disabled until a company is chosen.
With an instruction declared the toggle
shows its kind pressed and disabled, followed by one summary line ("Autopass for
the rest of the round" or "Autobuy <company> · <pool> preferred · until float ·
then pass"), a muted "· ignores <stops>" suffix naming any stops the instruction
ignores ("sales", "company starts", "president changes", "presidency threats"), a
"Stops next turn: <reason>" status when the session's
`instructions.warning` reports that the instruction would stop at its next
evaluation, followed by an underlined Ignore link when that reason can be ignored,
and an inline Cancel button. A small "?" icon at the end of the row
opens a popover listing when an instruction stops on its own. Once Autobuy has a company and
pool, the "?" moves inside the bordered settings tray as its last item. It is hidden while the
row shows a stop reason: the stopped notice, or the warning on a declared instruction. While a kind is
selected or an instruction is declared, the popover splits that list into "You
choose", the four stops a player may ignore (a company started, a president
changed, shares sold to the bank, a presidency threatened), each with a switch
on the then-pass track that is on for a watched stop and strikes the condition
through when off, and "Always" (stock limits and an unreachable Autobuy goal), as
bullets, closing with "Every new instruction starts with all of these on." The
switches edit the selected kind's draft before Enable and the declared
instruction afterwards. With nothing selected the popover is the plain bulleted
list. A refused Autobuy
purchase reports whether the share was unaffordable or would breach the ownership or
certificate limit, rather than a generic refusal. After an instruction
stops, the bar shows "Autopass stopped: <reason>" or "Autobuy stopped: <reason>" in the
tray outline, read from the stopped instruction the Game State keeps until the
player declares again or the round ends. When the
reason can be ignored the outline ends with an underlined "Keep going, ignore
<stop>" link that resumes the stopped instruction with that stop ignored as well,
keeping its position snapshot, so a different change it had not yet reported
stops it again at once. After Undo takes back a turn the instruction played, the reason
is "its turn was undone" and the link is "Resume". The goal
segment offers Float only for a company that has not floated, and Autobuy omits a
company, floated or not, with no such pool.

The toggle's selected kind, company, pool, goal, count, then-pass and ignored-stop values are
local component UI state. They are not staged selections: they are never
registered with LocalSelections, `Back` and `Undo` ignore them, and a stale
company or pool falls back to the first legal option. They belong to the player
the bar declares for: when that player changes, as when hotseat play passes the
turn, the next player starts with nothing chosen, and a new stock round starts
the draft afresh. Choosing or clearing a kind, and Enable, reset the draft's
ignored stops, so each new instruction starts watching every stop. Only Enable
and Cancel commit `SetStockInstruction` through the session with `outOfTurn` set;
the popover switches on a declared instruction, Ignore and Keep going commit
`SetStockInstructionStops`, which keeps the instruction's position snapshot, so
switching a stop back on still counts changes made since the instruction was
declared.
Controls disable while the session is busy, while viewing history, or when the
action is no longer valid. The existing Pass / End turn button keeps its behavior. Undo also
offers the turn the player's own instruction last played, and stops that instruction.

No history surface ever presents a standing instruction: round status, the
stock panel's history list, the shared game history, the position panel's latest
line, and history stepping all omit SetStockInstruction, SetStockInstructionStops
and StopStockInstruction,
which count as bookkeeping for navigation. The runtime's automatic FinishStockTurn
and BuyShares actions render and step exactly like the same actions taken by
hand, with no automatic marker, so history never reveals that an instruction
existed. Stepping also stops before each of the viewer's own moves, whether they took it or their
instruction did, so that they can ask for an undo vote there, and never for that reason before
another player's. Where only unshown actions lie between an ordinary stop and the viewer's move,
that stop moves to just before the move rather than a second one being added, so what is unshown
changes neither how many stops there are nor what they look like. Hotseat play and Explorations,
which have no votes, add no stops. This is a
presentation rule; Game State itself remains public.

An exploration starts with no standing instructions, including after Undo
reaches back before its starting point or before a live declaration: no
player's live instruction acts inside it, and the bar starts undeclared.
Instructions declared inside the exploration act normally there, and Undo
redoes them like any other declaration. The live game keeps its instructions
unchanged.

### Run instructions

In a title with Run Instructions, the instruction bar at the bottom of the current action
region carries an Autorun row in every round. Alone it starts at the left edge; with the stock row it
sits at the far right of the same line, wrapping beneath at the left when the line is full. It
shows for a live seated player who presides over at least one open railway (never a private). History hides it,
and ordinary local hotseat play hides it unless the client is viewing as a non-active player.
The row's left edge is a pill in the inset surface of the Autopass / Autobuy toggle, holding an
uppercase "Autorun" label, muted until any of the viewer's companies is on and then in the
text color, and a token for each such company. A token that is off is muted and
brightens on hover; a token that is on is at full strength with a green outline. Pressing an
off token solves the company's best run from the published state and declares the instruction
with it; pressing an on token cancels it. A stopped instruction is not running, so its token is off
and pressing it declares afresh. The token shows its new state the moment it is
pressed and keeps it until the declaration lands and its presentation settles, or reverts if
the declaration fails; controls disable while the session is busy, which includes the solve,
but keep their appearance.
No text accompanies a running instruction. Text follows the pill only for a problem: a solve
that cannot prove the best run within a second declares nothing and shows "The best run could
not be found in time." in the negative color, and a stopped instruction shows "<company>
stopped: <reason>" in the muted color with an underlined "Keep going, ignore lower runs" or
"Keep going, ignore lost trains" link when the reason can be ignored, and an underlined "Dismiss"
link that cancels the instruction. A "?" after the pill
opens a panel above it: a sentence on what Autorun does, a definition of each optional stop
("Train loss": it loses a train; "Lower run": its run earns less than when you set it), a grid
with one row per company (token and name) and one switch column per optional stop, headed
"You choose" in its corner, and an "Always" list of the stops that cannot be switched off. A
switch for a company with an instruction, running or stopped, declares the change at once, and a
stopped token turns on only if the change ignores the stop that fired; a switch for a company with
no instruction is kept locally and sent with its declaration. Cancelling keeps the instruction's
choices locally for its next declaration. The row lists only the viewer's own companies and
instructions; other players' instructions are never shown, a presentation rule over public
Game State. Choices kept locally belong to the viewer who made them, and a failure message
belongs to the position it was shown for. Nothing here is a staged selection: Back and
LocalSelections ignore it. Undo offers the turn the viewer's own instruction last played and stops
the instruction, whose reason is then "its turn was undone" with an underlined "Resume" that
declares it again; changing its switches leaves it stopped. Automatic turns render exactly like the
same steps taken by hand; stepping adds stops only before the viewer's own moves.

While any Run Instruction is declared, the session solves before it submits every Action and
attaches the runs its effects need (see `research/18xx/run-instructions-design.md`). The session
is busy while it solves, so the table disables its controls and holds incoming updates until the
Action is submitted.

### Merger autopass

1817 and 18USA add two rows to the instruction bar after Autorun, Mergers and then Sales, during
the merger and acquisition rounds only, for a live seated player who may declare the autopass,
and while one is declared for them. History
hides them with the rest of the bar, and ordinary local hotseat play leaves them out unless the
client is viewing as a non-active player. Each row is a pill like Autorun's: an uppercase label
as wide as "Mergers", muted until any of its choices is on, a token for each railway the viewer
presides in operating order, a thin divider, and one chip for the choices about other players'
companies: Trades in Mergers (pass on every converted company's shares) and Bids in Sales (pass
in every acquisition auction). A company token in Mergers passes its turn to convert or merge; in
Sales it keeps the company off the market. Tokens and chips are styled as Autorun's tokens, an on
chip in the text color with a green outline. Each press declares the whole choice at once,
leaving out companies the viewer no longer presides, and the token or chip changes when the
declaration lands; controls disable while the session is busy. Turning off the last choice
cancels the autopass. A "?" after each pill explains its row and that the choices last until
the acquisition round ends.

The autopass stops passing one choice and hands it back when Trades could cost the viewer a
presidency, or when they undo one of its passes. The row of that choice then shows "› <choice>
autopass stopped: <reason>" in the stop notice style, with an underlined "Resume" that turns the
choice back on unless the threatened decision still waits on them. Changing any choice clears
the notice. An autopass declared before these choices existed shows every choice on; once it
stops, every choice shows off, its notice sits in the Mergers row, and Resume turns every choice
back on.

### Live maps in finance examples

The session derives map drawings, placed stations, current reservations, and tile
counts from its exposed `gameState`, including History View. Static maps, manifests,
layouts, and station colors come from title UI configuration. Shared modules have
no title dependencies. Prepared placements persist with the financial example.

Map inspection is manual local presentation state, separate from stock selections.
It is hidden during `updatingVisibleState`. Hex inspection remains valid while its
location exists; path, node, and slot inspection also require the same tile face
and a valid target in the displayed drawing. Returning to a matching historical
face can restore that inspection. Station exchange alone preserves the selection.
Stock Back and Undo retain map inspection; neither consumes it as a stock selection.

The shared MapViewer composes MapScene, MapInspector, and Common ScalingWrapper.
Fit, focus, pan, zoom, fullscreen, and style choices generate no Game Actions.
Style is local to each hotseat player in this session; reload resets preferences.
History controls use the existing Game Session history, including individual
system actions. Stock decisions are unavailable in History View. Live returns to
committed state; Undo reverses the player action and its automatic cascade.

The disposable FinanceMap panel exposes inventory through the existing tile
library. Browsing it cannot place tiles or change available counts. The table can
optionally display title-supplied board artwork under the same semantic map; the
workbench continues to use the generic presentation.

Desktop browser checks cover TOP station exchange and its reservation through
purchase, flotation, history stepping, Live, and Undo; 1889's retained reservation,
placed tile and inventory count through flotation and reload; and independent
hotseat styles without extra actions. Shared map tests retain fit/zoom/pan coverage.

### Track construction

The session owns a manual location → tile → placement selection. Placement includes
rotation and the mapping of old stop IDs to the new tile. A single remaining
placement is auto-selected only when choosing the tile; no reactive loop chooses
or commits Actions. Back pops the last manual stage, skipping any auto placement.
Undo clears a manual selection before invoking committed history Undo. Reselecting a
location or tile removes downstream choices.

Legal target IDs come from the same TrackConstruction evaluator used by LayTile.
The scene draws dashed green target outlines above ordinary borders and below
selection/focus. Activating a legal target stages its location; other hexes retain
ordinary inspection. Slot/track hit precedence remains unchanged, and construction
uses the containing location regardless of the hit's subtype.

Selecting a placement supplies a hypothetical drawing and migrated station and
reservation overlays to MapViewer. The candidate hex gets an inset dashed amber outline;
inspection/focus remains above it. The selected location is inspected as a whole
hex, so old path/slot identities never highlight the wrong preview object.
The inspector describes that preview. Inventory counts, treasury, action history
and the actual game state remain committed values until Confirm track.

Selections and targets are hidden in History View and while updatingVisibleState.
beforeNewState clears the selection. Back, Undo and history restoration redraw the
committed tiles and stations. Fit/focus, pan/zoom and player style do not change
the selection. Confirmation calls the session's LayTile method; Finish track calls its
FinishTrack method, which initializes the station step and transitions directly
to PlacingStation.
The prototype continues into station placement. Each committed lay appears in construction history with hex,
tile, rotation and cost.

Desktop checks cover TOP's manual rotation, Back, selection-clearing Undo, two lays,
second-lay cost, history, reload, and full Undo; and 1889's single auto placement,
Back skipping it, station-preserving upgrade, Finish track and Undo. Shared
semantic preview/target rendering is lasting; the control panel remains provisional.

### Upgrade preview

`session.tilePlan` (TilePlanModule) owns a player's look ahead at a hex: the tiles that may
one day upgrade it, tried in turn. It is local transient state and never an Action; Undo
neither reads nor clears it.

Availability: a plan may open only when no other choice takes map taps, so it is
`available` only while there is no construction choice, editable run, station placement,
offered city or title location choice, and never in History View or while publishing.
While available, the map's selectable hexes are exactly `tilePlan.locationIds`: each hex of
a piece track already reaches (the hex has track, or a neighbour's track runs to their shared
edge) that some tile may still upgrade. Every other hex is `aria-disabled` and lets taps
through, so the board's double-tap still enters full screen there.

Lifetime: the plan is a writable derived reset whenever `available` changes, so it closes as
the player's own map choice begins and never returns afterwards. Validity: it shows only while
its hex is still in `locationIds`, and each tried tile only while it still fits the tile
before it; another player's lay that ends the hex's upgrades closes it.

Intents and precedence: tapping a previewable hex opens a plan there, laid from the hex of
its tile group the title lays from; tapping the plan's piece turns its latest tile; picking a
ring tile tries it, dropping later colours; tapping away, a non-previewable hex or Escape
closes it. While open, every hex but the plan's piece is masked, the piece is outlined, and
`tilePlan.inventory` replaces the drawn tiles (MapModule.displayedScene) and `tilePlan.stations`
the drawn stations and open reservations (MapModule.displayedStationState, displayedTokens,
displayedReservations), above any track preview it can never coexist with. The stations follow
each tried tile as `TrackConstruction.futureStations` moves them: onto the cities the lay
carries them to, beside a full city with room drawn for them, or set aside and not drawn where
the tile reconfigures the hex or has no space left. TilePlanPicker draws the ring and a Preview
badge; it has no accept or cancel control.

The ring offers `TrackConstruction.futureLays` per level: every tile the map, the tiles and
the title's `placementRestriction` allow, whatever the phase, company or cash. A tile the
supply has run out of is shown dimmed and cannot be tried.

Verification scenarios (checked in the 1822 and 18RoyalGorge harnesses, Chromium and WebKit,
desktop and a 393 px phone):

- In a stock round, tapping a hex track runs into opens the ring around it with the rest of the
  map masked; a bare hex away from track, or one no tile can still upgrade, opens nothing and
  a double-tap there enters full screen.
- Trying a tile draws it on the hex and adds the next colour to the ring; trying another tile
  of an earlier colour drops the later colours; tapping the hex turns the latest tile and the
  next colour follows its rotation.
- A run-out tile shows dimmed and does nothing when tapped.
- Tapping away, tapping a non-previewable hex, or Escape closes the plan and restores the
  board.
- Tapping a gorge hex in 18RoyalGorge plans the whole gorge: green and brown gorge tiles show
  as three-hex pieces in the ring and lie across all three hexes on the map.
- With a plan open, the player's own track step, station placement, run or home choice closes
  it; it does not return afterwards. Undo undoes the last committed Action and leaves an open
  plan as it is.
- Zooming in before entering full screen leaves the ring centred on its hex.
- In 1894, trying 57, 15 and then a brown split tile (X19) on a city holding a station (Le Havre)
  draws the split tile without the station and the ring keeps responding; trying 15 again puts
  the station back in its city.

### Tile sites

`session.tileSites` (TileSitesModule) owns the tile a mouse points at in the Tiles tab's list
and the hexes it fits. It is local transient state and never an Action; Undo neither reads nor
clears it. Touch and pen never set it, so phones never show it.

Intent: pointing at a list tile shows on the map every hex it may be laid on next, as the
upgrade preview's first ring would offer it there (`TrackConstruction.hasFutureLayOf`): by the
current board, the tiles and the title's `placementRestriction`, whatever the phase, company or
reach, and even when the supply has run out of the tile. A tile that fits only after another
upgrade (a brown tile while the board has no green) masks the whole map. A hex of a tile group
shows its whole piece. The pointed tile stays set across the gaps
between list tiles and clears when the pointer leaves the list, a tile is clicked to open its
upgrade chain, or the Tiles tab closes; the chain modal's tiles never set it.

Precedence: an open upgrade preview holds the map, and pointing at a tile shows nothing until
it closes. Otherwise, in the live view the sites replace every other map mask (the player's
own placement choices, routes) for as long as a tile is pointed at; every hex but the sites is
masked and none is outlined. In History View or while publishing it shows nothing. It neither moves nor
zooms the map, so it is seen only where the Board or Map tab is open beside the Tiles tab.

Verification scenarios (checked in the 1856 harness, Chromium, desktop, with the Tiles tab
dragged into the History pane):

- Pointing at yellow 9 leaves the plain hexes lit and masks the cities, towns and laid tiles;
  green 59 lights only the yellow OO cities; a brown tile with no green on the board masks the
  whole map.
- Moving off the list restores the board.
- With an upgrade preview open, pointing at a tile leaves the preview's mask as it is.

### Station placement and track access

The session owns manual station → city-slot selections. An explicit click on a
hex or city with exactly one legal slot chooses that position; multiple legal
slots require a slot click or dropdown choice. No station is auto-selected.
Back removes the position before the station; Undo clears a manual selection before
undoing a committed action and its cascade. Selections are hidden during History View
and updatingVisibleState, and cleared by beforeNewState. Only session methods
create PlaceStation and FinishStations Actions.

The preview reuses station tokens and reservation overlays, plus the inset amber
hex outline. Legal station hexes use the existing green target outlines. Selection
and focus stay above those outlines; slot hit precedence remains unchanged.
The inspector sees the hypothetical token; treasury, supply and history remain
committed until Confirm station. Finish stations initializes RouteStep and reaches RunningTrains. Finish track initializes station progress in the same Action; Undo restores
the unfinished track step and removes that station progress. 1889 homes appear through PlaceHomeStations before the
first company operates; their placement is individually visible in history.

The Company access selector and Show reachable track checkbox are local inspection
state. Blue paths reuse MapViewer's semantic segment overlay below stop artwork
and selection. They identify ordinary reachable track, not a validated train run.
The blocked-city list names reachable rival-filled cities where traversal stops.
Station previews recompute access for the inspected company; cancelling, committing,
Undo and history recompute from their corresponding displayed stations. Access
paths are hidden during tile previews and visible-state updates. Viewport and
style changes do not commit gameplay or consume staged choices.

The Station placement example is prepared and uses fixture version 15. Desktop
controls are provisional; no mobile layout work is part of this slice.

### Title route choices

A title may offer a choice between runs through `titleMapRoutes`. While it returns routes the map
draws them, each in its colour, and frames them. The title's panel reuses `TrainRunTable`, with
`colorOffset` matching each table's swatch to its route. 1828's C&P keeps one run per revenue: a
single run shows its table and **Run train**; several stand side by side, each with
**Run this route** beneath it.

### Projected run

While the viewer can lay track or place a station for the operating company, the
autorouter solves that company's run on the map as displayed: the board's tiles,
including a previewed tile once it has landed or a title's staged private lays, with
the stations a previewed lay moves or a previewed station. The request carries the
company's runnable trains now; trains bought later in the turn are not counted.
Spectators, other players and History View see no projection.
The session's ProjectedRunModule owns the request, the latest solved run and its map
overlays. The solved run survives previews, the company's own actions and their
publishing, and is forgotten when the operating company changes (including between a
company's turns). GameTable drives one solver worker from the title's
`createRouteWorker`, whichever action panel the title draws, for as long as the table
is shown: a request made while one is in flight replaces any waiting request, and only
the newest is sent next. A solve that fails, or a worker that cannot load, clears the
projection; a request waiting on a failed worker goes to a new one.

The action panel shows a Projected run table below the track or station prompt,
itemized like the run step's train income; its rows focus their route. Titles that
draw their own construction panels (1846's station mode) place the exported
`ProjectedRun` there. The map draws the projection as an ordinary route overlay, where
no committed or edited routes are shown, including while a new state is presented.
Until the newest preview is solved, the previous projection stays where all its paths
still exist on the displayed map, so the run does not blink out between rotations.
Projections never change Game State or Actions.

### Depot train purchases

The Train purchases example enters BuyingTrains directly. The title's TrainRules
supplies the depot and policies to the session. The session derives offers,
company rosters, allowance usage and the current train limit from exposed gameState.
Unavailable offers state the rule or implementation boundary. Purchases that
advance a phase use the phase-change and compulsory-discard flow below.

A title may add to each train bought this turn through OperatingActions' `purchasedTrain`
snippet. The Purchased list then gives each train a row, with the additions in columns.
1862 shows the train's warranties as three pips, hollow where one may still be bought,
and a "+1 warranty" button. The button stays in place, disabled, while an Action is being
sent, so the rows do not move between presses.

Train selection is one manual local selection, with no automatic selection. It names
an actual finite train or the next deterministic unlimited identity. Back clears
that choice. Undo clears a manual selection before undoing a committed purchase.
History and updatingVisibleState hide the selection; beforeNewState clears it. A stale
choice cannot confirm without passing the same evaluator as the BuyTrain Action.
The component calls session methods; only explicit confirmation buys the train.

Published card art, on depot trains and on the auction's lot card, replaces the generic
button or card only once its image has loaded. Until then, or for good if it fails, the
generic presentation names the train or lot. It stays invisible for its first 200 ms, so
art that arrives from cache replaces it unseen.

The preview highlights a selected depot rank and states its price. Money, supply,
rosters and purchase history remain canonical until confirmation. History restores
those values, and returning Live does not restore a cleared selection. Map inspection,
styles and viewport controls remain independent. No map overlay represents an
uncommitted train purchase. Existing station/track examples do not skip the missing
route and dividend steps to enter BuyingTrains. Finish operating turn checks compulsory train ownership before advancing.

Fixture version 13 preserves old saves. Train purchase controls remain provisional.

### Routes and operating results

RouteEditor owns the manual selected train, starting revenue center, ordered path
segments, and saved uncommitted routes. Session methods gate edits and construct
RunTrains. Save route stages a completed route; Confirm routes submits the full
set. The same authoritative evaluator produces per-center payments, per-train
revenue, distance and set-level track-conflict feedback. Invalid sets cannot be
confirmed. No optimizer or automatic route selection runs in the editor. A route's
title bonuses (a hex it passes through, a stop it makes) follow its payments in the
breakdown as "[location] bonus", and its revenue includes them.

Back removes one path, then the start, then train selection. Undo clears all manual
route selections before committed Undo. Selection overlays/controls are hidden in history
and during updatingVisibleState; beforeNewState clears them. The editor is rebuilt
from the next exposed game state. Reload restores committed results only. Map
style and viewport changes preserve selections. Save/edit/remove controls do not
mutate canonical state or generate Actions.

A selected train can start at a map revenue-center/slot click or the center
selector. Connected path clicks and Next track buttons append semantic path IDs.
Other hits retain map inspection. Selected paths are amber; saved routes have distinct
colors. Route selections retain only canonical location/node/path IDs, excluding
presentation fields from map selections. While route overlays are present, the reachability controls and blue
legend are hidden. Route overlays replace reachable-track overlays, retaining
the existing layer ordering below node artwork and selection. History renders
committed route overlays and itemized results for the viewed state.

FinishStations initializes RouteStep and advances directly into RunningTrains.
RunTrains stores OperatingResult and enters DistributingEarnings. The Routes fixture (version 15) supplies two trains and connected track
for each title. Zero/suboptimal submissions are permitted during this slice;
client-only automatic route suggestions belong to slice 18. No payout or market movement is
implied by a displayed route total. The route panel remains disposable.

### Earnings and round progression (slice 11)

Payout choice is manual session-owned local selection. Its preview uses the same
EarningsDistribution evaluator as DistributeEarnings. Back clears the choice;
Undo clears a manual choice before undoing a committed action. History and
updatingVisibleState hide the selection; beforeNewState clears it. Reload restores
only committed earnings. Confirmation shows recipient amounts, retained revenue,
rounding/bonus supplements and share-price movement; it never changes route
geometry. Committed payment details remain visible during train purchasing.

DistributeEarnings enters BuyingTrains. Finish operating turn is disabled while a
train purchase is selected or a compulsory train is missing. The rules own company
completion, the next operator, private income at OR entry and the return to stock
trading. The operating-step strip and company order reflect canonical state.
Undo across a turn boundary also restores automatic round and income changes.

The Operating rounds fixture (version 16) starts at the first company's track
step, with first-round private income already included and trains prepared for
both majors. Subsequent private income is recorded by StartOperatingRound.
The Routes fixture now continues into earnings and train purchasing. Phase changes follow the interruption contract below; emergency funding and
game-ending obligations remain in later slices.

### Phase changes and compulsory train discards (slice 12)

Phase changes keep the operating company and its turn open. PhaseChanges displays
the current deciding company and controlling owner, excess count, and the saved
continuation. Buy/finish controls are unavailable until every compulsory discard
is resolved. The step strip continues to mark the interrupted operating step.
Completed events show rusted and deferred train identities in phase history.

Discard selection is manual session state; Back clears it, Undo clears it before
committed Undo. History/updatingVisibleState hide the selection and beforeNewState
clears it. Reload restores the pending company and continuation without restoring
a selection. No automatic selection consumes an Undo. Confirming the final discard
resumes the original company automatically without starting another player turn.

A phase change started by exporting trains after an operating round has no
interrupted company: PhaseChanges says the operating round ends instead of naming a
company to resume, compulsory discards follow the title's discard order, and history
shows the export as an important "Exported" row with the exported train kinds and,
for several trains, their count.

Diesel exchanges reuse the manual train-purchase selection and confirmation, including
its exchangeTrainId. Preview shows the trade-in, price, and resulting phase.
Market trains appear separately from depot supply. TOP's retained 4+ trains are
marked as awaiting a final operation and unavailable for trade. Their rusting
is an automatic consequence of completing the next RunTrains action.

Fixture version 18 adds Phase changes and Diesel arrival examples. These exercise
phase/rusting decisions; phase-triggered private powers and game-ending effects
are integrated in their planned later slices.

### Corporate loans

For a title with loans, the operating step strip gains a sixth step, Loans, whose
status shows the interest paid or a default. Beside the strip's private actions the
operating company's loans, its limit, the interest each pays and the interest due are
shown, with a Take loan button while its president may borrow before interest; borrowing
commits at once, with no staged selection, and Undo reverses it like any committed action.
The train step's finish then ends only the train step.

The Loans step's panel names the company, its loans and treasury, and the interest paid,
with what each loan paid (and any loans borrowed to pay it) or that it defaulted. Repay a
loan, Take a loan and Finish turn commit at once; while both are offered the panel notes
that borrowing ends repayments. Company details show loans against the limit. A title's
loan table, where its interest rises with the loans outstanding, labels each row with the
money a loan pays. A title whose loan terms are fixed names no interest per loan. The game
information shows the interest one loan pays in the current or next operating round, what
it would pay in the next round ("$5 next $10"), and the loans the bank has left ("Loans 54
left"). History
records borrowing and repayments with their price moves, and interest as a company
row that is routine unless it needed loans or defaulted.

A title's own stock-round panels (1817's corporate actions and shorts, 1832's redemptions and
reissues) are stock actions of their own beside Buy and Sell, offered while they have
something for the player. "Company action" opens a card for each company the player may act
for, in the share cards' style: its token and price, its finances, and its actions as
immediately committed buttons. In 1817 these are Take a loan and Buy back a share (with its
price and the shares the market holds); once the player has acted for a company, only its card
remains open, headed "Acting for" the company. In 1832 the card shows the company's cash (and
what it may spend when reissue proceeds are locked), its redeemed holding and par, with
Redeem from the market or from each holder who may be asked (with the price) and Reissue (with
the share count and new par); acting for a company is the turn's only action. Choosing a panel
is a local selection that Undo clears; it never adds a Back control.

In 1832 a holder asked to allow a redemption sees a prompt naming the president, the company and
the price, with Allow and Refuse committed at once; other players see who is deciding. A
president deciding whether to protect a sale sees the seller, the shares and their proceeds and
the price the protection restores, with Protect and Decline committed at once.

### Combined construction, share issues and presidency claims

These switch on from the title rules the session is created with; a title renders them through
`OperatingActions` and the table's stock strip, with no title UI code, except for its own title
modes.

- **Operating mode** (`session.operatingMode`). For a title with `stationsWithTrack` or
  `corporateFinanceRules`, the operating actions show one of track building, station placement
  or issuing/redeeming shares, chosen with the operating-mode switch above them. The switch
  lists only modes available now ("Lay track", "Place station", and "Issue shares", "Redeem
  shares" or "Issue / redeem", with the title's word in place of "Issue", such as 1894's
  "Reissue") and appears when there are at least two, or when share issues are selected; before
  routes are run, share issues also sit beside "Run trains", and beside "Place station" in a
  title with a separate station step. It hides for a purchase offer, a company decision, a
  private selection or a pending station decision (a set-aside station's return, a private's
  free station, or a home choice). Choosing a mode clears the other
  mode's pending selection. Meaning: which construction panel and map targets are active.
  Produced from the legal actions, with the player's choice taking priority while that mode
  stays available; a selected private tile power always selects track. Lifetime: the choice
  lasts through the step's actions and resets on leaving the step, on a change of perspective or
  in history; a choice no longer available falls back to the derived mode. A view choice, not a
  step: Undo never changes it, and a derived mode consumes no Undo step. When the switch has
  three entries and its width is at most 360px, or four or more at 460px, each entry shows its
  short label ("Track", "Station", "Ferry", "Issue", "Redeem", "Run"); every short label is part
  of its full label, which stays the button's accessible name.
- **Title modes** (`session.titleOperatingModes`, `OperatingActions`' `titleMode` snippet). A
  title's own optional actions in the operating turn are entries in the same switch, between
  construction (or "Run trains") and share issues, listed only while legal; 1833NE's "Buy ferry"
  (or "Luxury ferry" when only the Luxury Ferry Service is open) is the first. The snippet draws
  the chosen mode's panel by id, and a title listing a mode must pass it. When a title mode is
  all that is left in construction, the switch selects it. A construction panel's prompt comes
  from `ConstructionPrompt`, which offers skip while construction can finish. Design survey:
  optional purchases beside construction also appear as 1894's ferry markers (bought access to
  London), 1849's purchasable tokens option and 18Scan's ferries; each is a title-owned action
  with its own panel, so the family supplies the switch entry and panel slot, not the action.
- **Combined construction.** With `stationsWithTrack`, track and station placement share the
  track step and the step bar shows Build, Run, Payout and Trains (and Loans), Build's status
  joining shares issued or redeemed, tiles laid and a station placed. Placing a station does
  not end construction, and the player can return to track. Station mode never offers
  `FinishStations`; skip and finish submit `FinishTrack`, which ends the whole construction
  window, and skipping ahead from Build stops at Run. When nothing can be laid, placed, issued
  or redeemed but another decision remains (buying a private or company), the station panel
  shows the decisions above "<company> can't lay track or place a station" with an inline
  **finish**; a selection in progress replaces the message.
- **Share issues** (`session.corporateFinance`). The panel shows the company's cash, treasury
  and market shares, plus a pool the title names when its holding decides whether the company
  may issue, such as 1894's IPO, and one button per legal count to issue or redeem, each
  committed at once; the first locks the turn to issuing or to redeeming. A title's rules may
  offer less: 1894 reissues all owned shares or none, with a note that par becomes F100, and its
  one operation a round closes the panel after the first press. When share issues are all that is left
  in construction, the switch selects them and the panel offers skip to end construction (its
  prompt reads "Issue shares or skip", without a comma). The
  panel gives way to a purchase offer, a private-power selection, a private track-power
  selection, a company decision and a pending station decision.
- **Receivership** (`session.presidencyClaims`, `session.familyStockPanels`). With a
  `receivershipRules.presidencyClaim`, when the player may take a company out of receivership
  the stock strip offers **Receivership** beside Buy and Sell, before any of the title's own
  panels. Its panel lists each claim as "buy 10% for price and become president", committed at
  once. At most one stock panel is open: choosing Buy, Sell or a title panel closes
  Receivership, and choosing Receivership closes them. The open panel is a local selection that
  Undo closes, chosen only while it has claims for the acting player. What a player picked
  inside a title's panel (`TitleStockPanel.selection`) goes when that panel closes, so Undo always
  acts on what is on screen; choosing the open panel again keeps it.

### Cash crisis and bankruptcy

A player who owes the bank more than they have gets a Cash crisis panel in the
operating step that caused it (the Loans step for unpaid interest), naming the debt.
It lists each sale that would raise cash without selling more than needed, with its
proceeds, as immediately committed buttons, or says none is possible. Go bankrupt
stages a confirmation that explains the consequences; Back or Undo withdraws it, and
history, reload and state replacement discard it. History records sales to pay the
bank and the bankruptcy with the companies it liquidated and the debt forgiven.

A bankruptcy from a forced train purchase records its row with the shortfall against the
train the president chose, and, when the player's remaining shares raised money for the
operating company, how much reached its treasury. The train the company then buys has its
own row, so the two together show how it could pay.

Bankrupt players leave the turn order. The players panel lists them after the others,
marked Bankrupt, and the ownership spreadsheet's turn-order sort places them last.
History also shows system events that change no company's cash when they matter:
exports, interest, and any system action the title describes. An action whose train
departures made the bank pay someone names each recipient and amount in its detail, and
the private it paid for when there was one ("Inventor paid PLE $30"). A title's own description receives the shared one, so it can add
to it rather than replace it.

### Short positions

Holdings are net: a short counts as a negative share. Player cards show a negative share
count and percentage, company ownership tables list the short holder with a negative
count, and a portfolio entry for a short reads "Short n shares". The ownership spreadsheet
shows a short as a signed italic count in the negative colour, read as "short", and a pool's
shorts, such as the market's, count against its shares. Net worth subtracts each
short at the share price. History notes a purchase that closed a short and lists what
short holders owe on a payout; 1817 adds rows for opening a short and for the market
closing its shorts. 1817's stock round adds a Short stock action; it opens a card for each
company the player may short, with its price, size and open shorts, and Short as an
immediately committed button.

Compact company cards narrow their summary columns so a fourth value, such as loans,
fits without clipping.

A title's `companyMarks` appear after a company's trains as small dark chips, such as 1832's
"Coal" for West Virginia Coal Fields rights, whose description shows on hover and is their
accessible name. A mark a title flags `compact`, such as 1862's train permits, is a small
symbol kept out of the train row: it follows the company's name on the wide card, after the
name's last word when the name wraps, and sits under the company's token on the narrow card,
two to a row. An unstarted company's card shows its compact marks in the same places, at full
strength, and no station tokens once it has none left to place, as for a company reset to start
again. A title whose stations are paid for another way sets `hideStationCosts`, and the
card leaves the cost off the company's remaining station tokens. A title's spreadsheet column
may draw marks in place of text, as 1862's Permits column does with the same symbols. A title's `companyOrigin` appears as a band under the card's header naming
what the company was formed from, such as "System of [CoG] CoG & [GRR] GRR" with each
company's token. Neither belongs in the summary row of figures. An origin that names a connection,
such as 1870's "Destination: Denver", is a dotted link on a live card: clicking it frames the two
places with no margin beyond their hexes, so that the map can pan even where it cannot zoom, and
outlines the second place. Clicking it again frames them again; any other map focus or a place link
clears the outline. A read-only card, such as one in the Lightbox, shows it as plain text.

### Sold-share redemption

A title whose directors may redeem shares just sold (1839 §7.4) holds each such sale in
`RedeemingSoldShares`. `SoldShareDecision` takes the action area: the company's token and name, the
shares sold, the treasury and price, and two buttons, "Redeem for" the cost and "Let the price drop
to" the price declining leaves. Everyone else sees whom the table waits for. `PoolRedemption` is a
title stock panel listing the companies whose pooled shares the acting director may redeem, with a
button for each number their treasury can pay for. Each button is one Action; neither panel keeps
local state.

### Title rounds

A title may name rounds of its own that follow an operating round (1817's merger and
acquisition rounds). The turn header then reads the round's name and the operating
round's number, such as "Merger round 2.1", shortening to its abbreviation like OR/SR;
history groups its actions as a round of their own, such as "MR 2.1", from its start to
its end action. A round that follows a stock round (1832's merger phase) takes the stock
round's number, "Merger phase 3"; held within an operating round it takes that round's, and
history then shows the operating round as two sections around it.

1832's merger phase replaces the operating panels for the player deciding. The proposer
chooses in two steps: "Merge <company> with" and a row of partner tokens (preceded by a row
of their own companies when they preside over more than one), then up to three outcome tiles
for the chosen pair, each committing its proposal: "Form <System>" with its price per share,
and "<buyer> buys <target>" each way with the price of the target's shares. Yielding
initiator status appears only as its result: the other company buying, or a choice of
president inset in the System tile, one row per player with their colour, when the other
president would preside instead; the chosen row is tinted with that player's colour, and the
whole tile takes the hover tint so it still reads as one button. A lone company or
partner is chosen automatically. The company, the partner and a yielded presidency are
manual stages of one staged selection; Undo pops the latest first (the other president's
presidency, then the partner, then the company), choosing a company or partner anew clears
the stages after it, choosing one's own presidency clears that stage, and every new state
clears them all. Pass ends their proposals. The partner's president sees the proposal with Agree and Refuse.
A buyer's president short of a takeover's price sees, centred, "<buyer> takes over
<target>", a breakdown (the target's shares, less the buyer's treasury and their cash, to
the amount still to raise), a note of what the buyer pays them for their own target shares
once the takeover is funded, the sales made so far, and
a card per company with each sale they may make, capped at what the rest needs, and a buyer over its train limit sees, centred, "<company>
discards <n> trains" with its limit and that discards go to the open market, a train badge
per kind of train with its count, and Discard once a kind is chosen (a manual stage that
choosing the kind again or Undo clears). Other players see who is deciding. History records
Systems formed and takeovers as important rows, proposals and answers, funding sales with
their proceeds, and discards.

1817's merger and acquisition rounds replace the operating panels with a panel headed
by the round's name and a card for the company being dealt with, in the share cards'
style: its name and price; its size, treasury, loans, trains, privates, stations and any
closing zone; and the current
decision as immediately committed buttons in the card's foot. Other players see whom the
round is waiting for.

In the merger round the president converts, the button naming the new size, the treasury
shares it adds and the stations it would owe with their cost, or passes; each company it
may merge with is a card of its own below ("Or merge with") with its treasury, loans and
assets, whose Merge button names the merged size and price, the treasury shares the merged
company would hold and its stations. While players trade the converted company's treasury shares, the
panel names the shares left and their price, who chooses now and who follows; that player
buys a share, sells a named block (unless president), or passes. Sell buttons show
the share count and proceeds, and commit through the session immediately. A sale ends
that player's turn. Shareholders with no cash or no treasury shares available still
receive their sell/pass choice. These choices add no local selection or Back step;
Undo restores the committed action through the usual history lifecycle.
The president then takes loans and finishes, buying the stations
owed (the panel says when the treasury cannot pay, and the button reads Finish and
liquidate). A merged company over a limit removes a named station or discards a train.
History records conversions and mergers as important rows, purchases with their price,
sales with their quantity and proceeds, the
stations bought or the liquidation, and the removals and discards; players' passes are
routine.

In the acquisition round the panel also lists the companies still to offer as tokens. The
president offers the company for sale (the button giving its opening bid) or keeps it.
While it is auctioned the panel names how it came up for sale and the high bid; the bidder
stages an amount with the shared bid control, starting at the minimum and limited to what
their companies could pay, with the companies that could pay it named, and bids or passes.
The president of the company for sale may bid only the minimum, so their line gives what
their companies could pay and that they bid the minimum each time, or the increment over the
high bid once there is one. Below it every player sees who can buy: each bidder's place in
the bidding, the tokens of their companies that could pay the minimum, and the most any could
pay, the president's row adding the same rule on a line of its own; Every company lists what
each could pay. While a company is on offer or for sale, each company card that could pay
for it notes beneath its figures what it could pay for that company.
The staged amount resets when the bidding changes. The winner chooses the paying company
from a card for each that could. The buyer's card then heads the panel, noting what it paid
and the loans it took on and repaid, and it takes loans, repays loans it took on, and
finishes. A company over its limits after a merger or an acquisition gets its own panel to
remove stations or discard trains. History records offers, bids and passes, auctions of
companies in a closing zone, acquisitions with their price and any Golden Parachute paid,
the bank's liquidations with what departing trains and the Golden Parachute paid, unsold companies,
the holders' payment per share and repayments. A formation with the Loan Shark notes the
$60 it brought.

## Private exchanges and lifecycle

Private-company cards show ownership, income, closure, and eligible exchanges.
Selecting an exchange creates a manual session selection naming its owner and target.
Back clears that selection; Undo clears it before undoing committed history. History
and updatingVisibleState hide the selection; beforeNewState clears it.

An optional Dôgo exchange can belong to a different player than the ordinary turn.
The first active identity remains the ordinary decision owner; additional active
players may only exercise their own exchange. The example session preserves this
order for ordinary hotseat controls. Local hotseat exchange confirmation explicitly
names the private's owner; other clients only submit their own player's choice.
Components invoke session methods, never construct actions.

Phase history lists private closures, forced exchanges, and income changes.
Concession closure occurs with the company's earnings distribution. Prototype
version 20 adds four-player Private exchanges and Private phase effects examples;
ordinary game setup and negotiated powers remain later slices.

### Negotiated purchases and private powers

The disposable company-decisions panel is session-owned. Asset/price selection,
private tile placement, and early train selection are manual local selections. Back
clears the selection; Undo clears a manual selection first, then uses engine history.
Selections hide during updatingVisibleState and History View and clear in beforeNewState.
Committed offers, seller tile choices, and track-permission requests remain in
Game State across reload. Their entitled player decides before ordinary play resumes.
Other stock, construction, route, and train controls remain unavailable meanwhile.
Same-player purchases settle with one explicit confirmation. When a title lets owners
fund a train offer the treasury cannot cover, the offer form states each contribution,
"[owner] pays [amount] toward it", while the offer is valid. Another player's
private lay is selectable only through explicit Local Hotseat input; Hosted clients
remain limited to their associated player. All Actions are constructed by the
Game Session. Tile previews reuse the shared tile renderer, and committed changes
appear on the authoritative map. Track requiring another owner's consent says
Request track permission before submission and shows the proposed tile to that owner.

Between operating companies, an eligible private owner may act or Continue operating
round. Continuing declines only that window, retaining the unused power. The choice
and resulting automatic company start form a normal Undo history step. Automatic
private income and required home stations resolve before this optional window.

Use privates selects a lone private tile, location or confirm power for the player only when no
other power of any kind is open; with a train, marker, station or exchange power beside it, the panel lists them
all and waits for a choice. A station power's button reads "Place the [private] station for
free".

The prompt to return a set-aside station shows that station's token above its text, and stays
on screen for the acting player until the next choice appears, including while the return and
any instructed runs it needs are applied.

A province border draws as three rounded dashes on each hex side, with a dark edge, as printed;
the pattern is centred on the side, so the hexes on both sides draw the same dashes.

A local-line marker with `onTile` (1894's LSQG) stays once a tile is laid, as a small boxed tag
in the hex's bottom corner, or its top corner when a city or revenue is close to the bottom.

A one-space city holding a second station (1894 §7.3.8) draws as a two-space city in the map
view's `sharedCityLayouts`, with its track running to the pair and its revenue placed clear of it.
While it holds one station it keeps its own layout, so the first token moves when the second
arrives. A city with no shared layout falls back to the second token beside the first.

A private lay that offers a station (a title's `stationPrivateIds`, such as 1830's D&H)
leaves a committed private station decision in Game State. While it is pending the
track picker gives up map clicks, the placement mask and focus show the laid hex, and
the action panel asks "Place the [private] station for free?" with Place and Decline when one
city is offered, or "Click a highlighted city to place the [private] station for free, or
Decline" when several are. Place, a click anywhere on a one-city tile, or a click on an offered
city of a multi-city tile submits PlacePrivateStation directly; Decline submits
DeclinePrivateStation. There is no confirmation stage. A placed station shows the
station step as Placed and the step completes automatically.

A private power that marks a location (a title's `markerTerms`, such as 1817's
bridges) appears under Use privates as one immediately committed button per location,
"Place [marker] on [location] ([private])". Placed markers join the map's printed
markers, by the names the title's map view gives them, in the live and historical maps.
Printed `revenueSymbol` markers (1832's and 1846's port anchors, 1846's meat-packing
horns) take the clear corner farthest from the hex's drawn revenues, keeping room for a
token that may cover them, or the title's `symbolPositions` (1832's New Orleans and
Norfolk at the bottom, Miami at its right side), and are left out where the tile prints
the symbol itself. `symbolPositions` are fitted to the printed hex: a laid tile keeps them
only where its stops, revenues and labels leave them clear, and otherwise its symbols take
clear corners, a symbol row that fits no corner together splitting into a corner each
(1846's two ports on a green Wheeling).
A token a private places (a title's `token` marker art: 1832's Cotton, Port and Key West,
1846's Steamboat, Meat Packing and Boomtown) is drawn alone, without its company, at
radius 10.5, never shrunk. `'corner'` takes the clear corner farthest from the hex's drawn
revenues (Cotton, Boomtown), `'centre'` the hex's middle (Key West in Miami), and
`{ covers }` takes the place of the symbol the hex shows (Port over the port anchor, the
Steamboat over both of a hex's ports), hiding every copy of it, or a corner where it shows
none. Marker art that changes with play (a title's `markerArtFor`) is read from the state
shown: each historical map uses its own snapshot's, so 1846's horns are hidden on the
other meat-packing hex only from the moment its marker was placed. In a crowded hex it covers track before
a station, revenue or label. Its tooltip, inspection and history name it with its company.
A title may outline such a token, or the station standing in a city space through a
`stationOutline` marker on its hex, so that it reads apart from the tokens around it. The outline
comes from the hex's markers, so it shows on previews and historical maps alike. 1870 outlines each
destination station in amber from the moment it is placed; gold is lost on yellow tiles, and black
reads as an ordinary station's city circle.
A title's reusable private lays (1817's coal mines and ranches) stay offered until its
terms end them. A lay can also clear markers (1817's city tiles clear the ranches beside
them), which leave the live and historical maps with it. History notes what a lay paid
its company or which privates it closed (1817's Mountain Engineers, city-tile privates
and used-up coal mines and ranches). An operating round's start
appears in history as Private income when privates paid companies (1817's mail).

A pending par after an opening award (a title's `parAfterAward`, such as 1830's B&O)
replaces the auction panel with "[player] sets [company]'s par." Only the entitled
player sees the par prices, as buttons in market colours. A click submits ParCompany
directly; the auction then completes and the first stock round begins.

### Compulsory train funding

The prototype funding panel shows the selected train, remaining shortfall,
ordered liable owners, and only the current legal funding choices. FundTrain is
an explicit committed decision; its funding record persists across reload.
Issuance and contributions require explicit confirmation of the displayed amount.
A share-sale selection is a manual Game Session selection: Back clears it, and Undo
clears it before reversing a committed Action. Selections hide in History View and
while updatingVisibleState, and clear in beforeNewState. Components call session
methods for every Action. Other operating and stock actions are unavailable during
funding. Any-turn private exchanges remain available under the title's terms,
including out-of-turn exchanges when supported. Their existing selection and
confirmation controls preserve the funding obligation. Only the responsible
player may perform funding actions; exchange-only permission enables none of them.

The selected train purchase uses existing phase-change and discard handling and
returns to ordinary train buying. Bankruptcy is a system consequence of exhausted
legal funding sources unless an optional private exchange is still available. In
that case, the funding window stays open and the responsible player may exchange
or choose Declare bankruptcy. A presidency-changing exchange transfers funding
responsibility to the new president while retaining the train and sale history.
Once bankruptcy is declared, the panel shows the company, player, and remaining
shortfall and offers no further gameplay actions. Engine Undo restores the funding
state, including the contribution that triggered bankruptcy. Final scoring is a
later slice. Prototype save identity is version 22.

A title may let the president help a company that already owns a train, from cash
alone (1832's Systems). That help is optional, so the ordinary train list and
finish stay in place instead of the funding panel. The funded train carries a note
of each contribution, and choosing it records FundTrain, the contributions and the
purchase in one step. History reads "Helped buy a train" rather than "Must buy a
train".

### 1817 merger and acquisition station choices

A duplicate New York placement requires a choice even below the eight-piece limit.
The Company limits panel first offers only stations in the conflicting hex. Each
button shows the current tile with a red cross on the placement to remove and names
the upper/lower (or left/right) city. It uses the map's canonical face and drawing
in both board presentations. The prompt explains that one station stays. The
other returns to the charter unless excess beyond eight must leave play.
After conflicts, any remaining station-limit choices precede train discards.
Buttons call the session's RemoveStation method directly and disable while busy,
updating visible state, or viewing history. Engine Undo restores the placements
and decision. Action metadata determines whether history says the piece returned
to the charter or left play; presentation never reads patches to infer it.

## Game table shell

The table shell owns the two-column layout, sidebar tabs, phase header, single
header Undo control, action-area boundaries and map viewport. It uses the existing
HistoryControls, DefaultTabs, GameChat and ScalingWrapper. Portfolio details can
be collapsed locally; neither expansion nor tab selection changes Game State.
MapScene renders directly in ScalingWrapper without a map card or inspector.

History navigation uses one visible toolbar: above the horizontally scrolling
table below the shared layout's 640px breakpoint, and in the sidebar at wider
sizes. Both locations use the same table palette for enabled and disabled
controls. Browser coverage checks TOP and 1889 at phone, breakpoint and desktop
widths, including resizing back to mobile.
The operating company in the phase header uses title-defined initials below that
same breakpoint and its full name at wider sizes; its token remains visible.
In the paned layout the header centers the round / company group and
appends the active player names, or History, after a further separator; Undo and
the artwork toggle stay at the right edge. When the centered group cannot fit
with symmetric margins, the round label compacts first and the group then yields
toward the left rather than overlapping the controls. The non-paned layout keeps
the round group at the left and Undo at the right, without the active player's name.
In History View the header names the player whose move is shown last, and the company the title names
for that move. Where that move is over and the viewer's own comes next (the session's
`shownMoveIsOver`, derived from the displayed state and the viewed history), it names whoever's turn
it is and their company, as in Live View; the position panel keeps describing the last move.
Verification: step back as each player past another's End turn, past a pass, and past a round's
start; the name is theirs after an End turn and a round's start, and the passer's after a pass.

The session's map.select is the common map-intent entry point for both the
table and the logic workbench. While track choices show, a click selects or rotates
track, or moves a station between the previewed tile's cities, and never inspects. Otherwise route extension/start takes precedence, followed
by station selection and ordinary inspection. The existing session
owns all selections and invalidates them through beforeNewState/updatingVisibleState.
The shell does not create another selection state or publish Actions itself.

Header Undo delegates to the title session's existing undo method and is disabled
while busy, changing visible state or viewing history. hasLocalSelection reports the
same selections consumed by that method, including TOP's split selection. Embedded action
controls suppress their duplicate Undo buttons only in the table composition;
Back remains local to the active flow. History controls and history rows use the
existing History interface. The action list shows processed player Actions; system
consequences remain in canonical history and are navigable with HistoryControls.

Map, Market and Spreadsheet tabs sit between the action panel and the content
viewport, outside ScalingWrapper. Selection is local to the table and does not
clear an Action Selection or change Game State/history. The map stays mounted with
its viewport dimensions intact while inactive, preserving pan/zoom and inspection;
inactive panels are hidden from assistive technology and inert. Market renders
canonical visible-state prices and company markers. Spreadsheet is a placeholder.
Arrow keys, Home and End navigate the tabs; tab selection never scales with the map.

The Market panel now renders StockMarketScene directly in its own ScalingWrapper,
with no market heading, order summary or nested scroll frame. The scene owns only
the market spaces and company markers; the prototype StockMarket view composes
that same scene with its existing inspection chrome. Map and Market retain separate
pan/zoom positions while mounted; their shared tab strip remains outside both.
A title that declares board areas gets a Board view: the same map scene as Map,
interactive in the same way, in the current generic or published presentation,
with table panels drawn into those areas: the StockMarketScene in the market area
and the Depot tab's train table in the depot area. Each panel keeps its natural
layout and is scaled as a whole to fit its area, horizontally centered and aligned
to the area's top, so it zooms with the map. The board's depot panel sizes to its
roster and stacks the current phase and train limit, enlarged, to the roster's
left, flush with its top. Areas are in map units, so they lie at the same place
relative to the hexes in both presentations; the generic view extends its bounds
to include them. A title may also supply board information, drawn inside the
market panel in the largest empty rectangle of the market's lower-right corner so
it shares the market's scale; TOP stacks its tranches there, one row per tranche
(one, two, then three slots), with slots about 1.4 times the size of market
tokens and empty slots outlined in the muted text colour. A locked tranche's row
is dimmed, with a lock in each empty slot. A title may draw a panel of its own in
a third area (`boardAreas.panel` with GameTable's `boardPanel`), given a way to reveal
a hex: 1862's charter board lists the dealt charters as the board's IPO areas do,
the first group in rows of four, then the B and C groups and those out of play, each
token naming its company, home and permits and revealing the home on the map, with the
company's permits over its lower right corner; started companies are faded with their
permits, and companies out of play, which have none, faded and struck through. The panels
behave as in their own tabs,
including market hover and move animations. A panel's box may overlap hexes in its
empty corners; only its drawn content takes the pointer, so those hexes stay
selectable. Shikoku 1889 draws its market at the upper left with the map nested
into the market's empty lower-right staircase, and the depot to the market's right,
top-aligned with it, above the island's northeast. 1830 draws its market at the upper
left with the map nested down and left into the market's empty lower-right
staircase, and the depot to the market's right, top-aligned with it, above the
map's northeast.

In the paned layout Board is an optional tab, so a saved arrangement without it is
left unchanged and can add it from the pane menu. A new arrangement for a title with
board areas places Board before Map in the map pane. When the paned workspace opens
with Board and Map in the same pane and Map still the initial selection, Board is
selected instead. Below the paned breakpoint the Map tab shows the board
instead, labelled Board and selected by default, and Market is an optional tab.

Map framing (placement choices, route previews, company starts, hex, company and
route focus, history steps and their restores) applies to every open map view,
Map and Board, each with its own bounds. A flow that brings the map forward
selects Map only when Board is not already visible, and Board where no Map tab is open.

A Full / Map / Market / Depot sliding toggle, labelled in sentence case, focuses the
board. It lists Market and Depot only when their areas exist, and Map, which frames
the hexes, only when they span less than nine tenths of the board, so a board that
prints its panels in the map's own corners, such as TOP's, has no Map. In the paned Board tab it overlays the upper-left
corner at a fixed size, and the view keeps a 44px screen-space inset at the top so
the fitted board rests below it; the board still pans beneath it when zoomed.
Below the paned breakpoint it sits centered in a tight strip above the board.
Choosing one animates the view to fit the whole board or that area and marks it
selected; choosing the selected one again animates back to the view captured
before the first focus, even after switching between targets. A manual pan or
zoom clears the selection and forgets that view. Focus never changes Game State.

An Auto zoom switch on the board, labelled Auto below the phone breakpoint, sits at
the top right of the paned Board tab's overlay and at the right end of the strip
above the board below the paned breakpoint. Its on track uses the table's positive
green. Turning it off stops the board's map framing for placement choices, route
previews and their restores, company starts, and history steps, including restores
captured before it was turned off. The Map tab keeps framing when the board is a
separate tab. Explicit hex, company and route focus, board focus and artwork fitting
still move the board. The boardAutoZoom family preference persists the choice
across reloads and 18xx titles and defaults to on. TOP and 1889 need updated Logic
and matching UI Artifacts because the backend validates the added preference key
against the published Logic schema.

The Companies view lays its cards out in reading order, left to right, wrapping
onto new rows and scrolling vertically. The tab menu's Rows choice is Wrap or One row (see
Tab settings). One row keeps the cards in one that scrolls sideways; there a vertical mouse wheel scrolls the
row sideways, passing through once the row reaches its end, and Shift, Ctrl or a
sideways gesture keep their usual behaviour. The companyCardsWrap family preference,
which defaults to on, decides for panes that have no choice of their own.

The menu's Cards choice is Narrow or Wide. Wide draws each card in the wide
style of the operating-order chips' expanded card, with owners beside privates and
powers, a station token per remaining station, and the last run. Every company
card, narrow or wide, has the raised header. Wide cards fill the view's width rather than sizing to their
content. With Wrap, each row is shared evenly by as many cards of at least
300px as fit, so a phone shows one full-width card per row; in One row, each
card is 400px or the view's width if narrower. A wide card shrinks to fit: its name
wraps, its station tokens wrap, its prices wrap onto a second line, and below
380px its two columns split the width evenly. It shows all its owners and privates
rather than scrolling them. The companyCardsWide family preference, which defaults to
off, decides for panes that have no choice of their own.

Market cells share single-width borders with values at the upper left. In the
dark table, neutral (white) cells use the raised table surface and table borders,
while colored cells keep each market color's hue at dark-surface lightness,
blended toward the raised surface. Prices are readable but slightly subdued so
company tokens remain the brightest elements on the board.
Company tokens keep their artwork unchanged and gain a thin dark ring so they
sit off the cell without altering their colors; the expanded-stack backdrop uses
the inset surface. The prototype market view
keeps its light rendering. Small
lower-right up and lower-left down arrows indicate the current titles' dividend
edge turns; these are static annotations, not controls or staged movement.

Company order sits between the action area and view tabs, outside ScalingWrapper.
Its ordered token list follows the displayed OperatingSet, including completed
companies, with completed turns dimmed and no checkmarks. The current company uses the ordinary
pill styling; its operating status remains available through accessible semantics.
Pills sit below the operating-order heading. Each places a 38px company token filling the rounded left end
beside two compact lines: the available station-token count and tiny token icon
alongside dollar-prefixed cash above the owned train names. The token count and
icon are grayed out at zero. These summaries follow the displayed state, not Action Selections.
During stock rounds it shows the prospective order supplied by the title's rules.
The strip owns no selection or Action; artwork has full company names available
as tooltips and accessible list labels. Interruptions do not substitute the deciding
company for the operator. Undo, history and reload derive the row from displayed
state. The same CompanyToken renderer uses title-provided artwork on map stations.

Company pills toggle one detail panel below the row. This inspection choice is
local to CompanyOrder and never initiates an Action or participates in Back/Undo.
Opening another company switches the panel; clicking the open pill collapses it.
There is no close button in the card. In the Operating Order strip the card lies over the panes,
below the strip or above it, whichever has more room, kept within the window; Escape and an outside
click also close it, and Escape returns the focus to its chip. Elsewhere the pill is the sole toggle
and the panel uses layout space above the tabs. The selected identity persists through visible
state updates and history; it is hidden while absent from the displayed order.
The panel always reads the displayed financial state, not staged purchases, routes
or station placements. Opening/closing it preserves map and market selections. Where it
uses layout space the map viewport yields height without adding a second scaling wrapper. Ownership rows distinguish owners and certificate pools;
private powers distinguish company ownership from the controlling player's privates.
Company cards do not list privates the company could buy.
Inspection does not depend on the active player or create a purchase offer.

The expanded card shows compact train badges directly beneath the company name,
with distance details in tooltips and an explicit No trains state. The header also
displays remaining station tokens with their current
placement cost under each. Costs come from title StationRules, with pending free
homes shown as $0. These are inspection graphics, not station-selection controls.

The president's ownership row is bold. A corporate president also shows a compact
“controlled by” line for its controlling player; direct player presidents need no
separate line. This is presentation of existing control, not a new control rule.

Private descriptions in company details are supplied by the title UI and limited
to powers affecting that railway’s operation, including powers gained on purchase.
Income, closure and share-exchange text is omitted. TOP describes Hunslet’s early
train purchase; 1889 describes Ehime’s unused sale-triggered upgrade and Sumitomo’s
terrain discount. Player-only powers are not implied to transfer with ownership.

No trains is red in both pill and expanded header when the inspected open company
requires a train under the title’s TrainRules for the displayed map. Trainless
exempt companies (including TOP PEIR) stay neutral. The signal is independent of
the active player and current operation step; it updates with displayed state.

The operating-order row stays on one line and scrolls horizontally within its
available width. Its heading and expanded company detail remain outside that
scroll area. Pills retain their natural size and the row uses a thin scrollbar.

On the narrow company card a train list too long for one line wraps beside the token, under
the company's name. Where a title hides station costs the station tokens are one line tall, so
the list also runs on beneath them, across the card to its right edge.

Train badges in the company strip and expanded header share TrainBadge. Backgrounds
use the train's title-provided phase color from the existing tile palette, with
contrasting dark text. They retain the train's own color as the game advances.

An owned train a phase change has made obsolete (it runs once more, then leaves) keeps
its colour and is crossed by one diagonal line in its text colour, clipped to the badge,
wherever a company's owned trains are drawn: the company card, operating order,
spreadsheet Trains row, run table (live and recorded), company purchase card, TOP's
branch split and 1817's merger discards. Its tooltip adds "Obsolete: removed after its
next run" and screen readers hear "obsolete" after its name; the card has no separate
note. Badges that stand for a train type rather than an owned train (depot, phase chart,
history rows) are never crossed.

A title may give an owned train tokens through `TitlePresentation.trainTokens`, such as
1862's warranties. Each token is one pip under the badge, in the surrounding text colour,
on the company card, operating order, spreadsheet Trains row and company purchase card;
run tables leave them out. A title that draws tokens gives every owned train's, and the
badges in a row line up at the top, so a row where no train carries one is no taller. A train that only its tokens
keep from rusting is striped diagonally in its text colour, under its name, and its pips
take the table's warning colour (`--rail-warning`), since each is a run it has left. Its tooltip
and screen readers get the title's description, such as "2 warranties: rusts after 2 more
runs".

Player panels use priority order, with a Priority deal marker on the first player
and a subtle border for the currently acting player. Cash, liquidity, shares, Certs (weighted count/limit), and current net worth precede the ownership table (company token, name, percentage; president
bold) and private-company table (income per OR and value). Liquidity is cash plus
one legal stock-sale block per company at current terms, excluding corporate cash
and negotiated private sales. During a waterfall auction, cash committed to reserved
or contested bids is excluded from liquidity; Cash still shows the full balance. Valuation is title-owned. All values follow the
displayed state, including Undo/history; no local selection affects them.

Shares totals directly owned share units, including multi-share president
certificates and numbered PEIR interests; it excludes privates and company-owned
assets. It is separate from the weighted certificate-limit count.

President ownership rows in player panels and company details share a small muted
P badge with an accessible President label, alongside bold text. The marker follows
the canonical president owner, including corporate presidents, rather than simply
the largest holding or the controlling player.

Title-selected company portfolio cards follow all priority-ordered player cards. They show direct company cash, shares, ownership, and net worth, with the controlling player identified separately; they receive neither a player priority marker nor player certificate-limit or liquidity statistics. TOP selects Union Bank; 1889 selects none.

During actionable track construction, all locations absent from the session’s legal track choices receive a translucent dark mask above map content. Legal locations remain clear without dashed target outlines; a preview uses the same single red outline as selection and hover. The mask follows the displayed construction state, including while accept or Undo is busy; it clears when leaving construction or entering history. Interaction eligibility remains separate. Masked spaces cannot be clicked or keyboard-selected during construction. The table ignores inspection-only clicks outside an actionable selection; the diagnostic workbench retains explicit inspection.

Hovering a legal track-lay location uses the same solid red outline as selection, without stacking a second outline. Masked locations receive no hover outline. Pointer exit, scene changes, and construction-availability changes clear this local presentation state; hover never selects or commits an action.

While the run-trains step displays autorouted routes and no train is selected for manual editing, the same translucent mask covers every hex outside those routes, except the other hexes of a printed area a route reaches (a two-hex offboard such as 1846's Pittsburgh), and no map space is clickable or keyboard-selectable. Selecting a train for manual editing or committing the run clears the mask while the routes stay drawn. While navigating history, the table map masks non-route hexes, by the same rule, whenever the settled position is a train run, and clears the mask at every other position. The historical map dialog masks non-route hexes the same way for run previews.

### Map track picker

Selecting a legal construction hex opens tile choices on a compact, evenly spaced circular arc around it. The arc prefers directly above the hex and rotates only as far as needed to clear viewport edges, without snapping to cardinal directions. It adjusts radius/size when rotation alone cannot fit. Choices match the map hex scale, shrinking only when needed to fit the viewport. Icon controls scale with the map. Both render outside the scaling wrapper and follow the hex through pan, zoom, and layout changes. Existing shared tile artwork and title layouts render each choice in a legal rotation.

Choosing a tile previews its first legal placement. Clicking that same map hex advances to the next distinct legal rotation, keeping each station on the tile city it was on where that rotation allows, otherwise its first legal station mapping; choosing another legal hex replaces the selection. Where the previewed rotation lets the hex's stations or reservations take another city, as a yellow OO tile laid over a station (1839 §15.3.1), clicking one of those cities instead moves them so that city's occupants change, keeping the rotation, and a hint below the cost chip names whose station moves ("Tap a city to move MSS's station"). The moved token slides from its old city over 200ms, its offset written as a `transform` attribute; the slide plays only on the previewed hex and only when a token changes city, never on a rotation, cancel or committed state, and reduced motion skips it. Before tile choice, clicking away dismisses the picker and no cancel icon appears. After tile choice, cancel collapses the visible choices into the hex before clearing the selection and closing the picker. The accept icon calls the existing session confirmation, including consent when required. Neither tile choice nor rotation commits an action. Back/Undo retain source-tagged staged behavior; lifecycle invalidation and history suppress the picker with the existing track selection. Clicking away from the initial tile choices, including another tab, clears that selection; a selected tile preview remains staged when switching tabs.

The table action area keeps construction status, cost and Finish Track, with selection controls on the map. The economy workbench retains its existing explicit controls. Verification covers both titles, on-screen arc bounds, preview/rotation/cancel, acceptance, history, reload, Undo, and tab preservation.

The map construction header reserves inline space for the pending cost. Choosing, rotating, cancelling, or accepting a tile must not add a cost row or resize the map viewport.

### Tile groups

A title may declare hexes one tile covers together (`MapViewDefinition.tileGroups`, such as 18RoyalGorge's gorge). While track is being laid, every member of a group with a legal hex is legal itself; hovering, selecting or previewing any member highlights the whole group as one outline, drawn along each member's outer sides only, and choosing any member chooses a legal hex of the piece. Elsewhere, such as station placement or inspection, members highlight one by one; a lay's history map outlines the whole group. The picker centres on the group's middle; its arc keeps clear of the whole group, and its cost and accept/cancel controls stand above and below it; clicking any member again rotates the preview as clicking the hex does. A lay whose rules place companion tiles (`TrackRules.companionTiles`) is drawn in the picker as one piece, in one drawing: the hexes' shadows beneath every hex, their shared sides without a seam, every hex at its board position and scale. Its landed preview shows every hex of the piece on the map before acceptance.

### Selected tile motion

The map picker owns local, cancellable 220ms DOM motion triggered by a tile-choice or cancel gesture, not by committed game actions. On opening, choices fly and scale out from the selected hex into the arc. The selected choice moves to the hex; other choices remain selectable in their original arc positions, leaving a gap for the chosen tile. Selecting a replacement returns the previous choice to the arc. Cancel interrupts the current motion, shrinks all visible tiles into the hex over 160ms, then clears the selection and closes the picker. Clicking away from the initial choices uses the same collapse. Reduced-motion preference skips the flight.

A session-owned, selection-scoped in-flight flag keeps the map on its current committed artwork until the moving tile lands, avoiding duplicate preview artwork. The picker is the sole writer during the motion; selection replacement, teardown, and visible-state invalidation clear it. Accept interrupts and finishes the preview before invoking the existing action. New gestures retarget from current DOM positions. No animation frame writes interpolated motion into reactive state. History, replay, and silent restore do not create selected tile motion; teardown cancels outstanding DOM animations. The masking projection remains based on displayed construction state throughout busy updates.

Selection cancel/accept controls use a local 120ms opacity fade on entry and exit. On cancel, the fade begins alongside the tile collapse. This is non-blocking presentation, including picker teardown, with no opacity transition under reduced motion.

Tile text uses geometric-precision SVG rendering so revenue baselines remain centered during small-scale picker animations without waiting for pointer-triggered repaint.

Printed location names are visible only until a tile is laid on that hex; the location name remains available in its accessible label.

Hovering a picker tile enlarges its inner artwork by 10% over 120ms, replacing the colored glow. This local hover feedback is independent of the outer flight transform; reduced motion removes its transition.

Viewport-driven picker repositioning settles with a 100ms CSS translate transition. Browser interpolation handles motion without per-frame reactive tween writes. Explicit opening, selection, and collapse motion disables this settling transition so the two mechanisms do not compete; reduced motion also disables it.

Private-company rows in player panels and company cards open title-owned descriptions on click or keyboard activation of the name. The shared floating layer centers above the row, flips or shifts against viewport boundaries, and locally rises 6px into place over 140ms (suppressed with reduced motion). The next click anywhere, Escape, or row removal dismisses it. This local information affordance neither stages nor commits game actions.

Tiles offered over the map, in the track-lay picker and in a follow-up tile choice, draw their shadow as two offset, faint copies of the hex inside their own SVG (`Tile` with `shadow`), not as a CSS filter, so a tile that moves carries no effect to redraw. A follow-up choice fades each of its tiles on its own, never the whole overlay. Accepting a track lay fades unchosen picker tiles in place over 120ms as the tile picker disappears. This non-blocking local exit does not delay confirmation or animate the committed tile. Cancel retains its collapse; reduced motion skips the exit.

A company portfolio header can expose its title-owned private description using the same click popover as private rows. TOP uses this for Union Bank; player headers remain ordinary headings.

During the opening auction's offer stage, the table shows the current auctioneer's legal lots, their face values and private income. Each Offer button commits through the session; no second confirmation is required. Buttons follow session authorization and busy/history eligibility. Undo remains the table's committed-action control. Bidding and stalled auctions retain the existing panel for now.

Offer-list location icons focus the Map tab using ScalingWrapper and select the referenced hex for inspection, without creating a game action. Clicking other row content opens its supplied description. Location icons and Offer buttons are excluded from description interactions. Company cards and player panels use the same click descriptions. TOP supplies PEIR numbered home locations and Vernon River Bridge's blocked hex; the shared UI does not infer geography from names.

Location focus frames a wider neighborhood around the hex. Repeating the same location-icon click fits the full map; a different icon focuses its location. The local focus toggle resets when the displayed financial state changes.

Operating order has a row of 21px miniature tokens in canonical order above its pills, which start shown (in the tabbed layout, as the player last left them) and collapse to the row alone, with no window. Companies that have already operated in the current operating round are grayscale and darkened, both as miniature tokens and as the token on their dimmed pill; other tokens are at full strength. The operating company is marked in both rows: its miniature token has a light ring in the table text colour, and its pill is 10% larger with a drop shadow and the same ring around the pill's token. Clicking the row toggles the operating pills beneath it. Showing them scrolls the operating company's pill as far toward the start as the row allows. While they are shown, a change of operating company (including history navigation) that leaves its pill not fully visible scrolls it to the start the same way, instantly: the scroll follows the displayed state, so it is not motion to order against the chips sliding. A Svelte action reveals the operating company, not an effect; collapsing hides them and closes any expanded company card. While the pills are shown and overflow horizontally, a subtle window on the miniature row encloses only the fully visible pills' tokens, following scroll and resize; partially clipped pills remain outside the window and are dimmed. The window disappears when the pills fit. Showing or hiding pills is local UI state and never changes selection or game state. Measurement uses passive scroll events and ResizeObserver, coalesced with requestAnimationFrame; its short local window transition respects reduced motion.

ScalingWrapper keyboard shortcuts toggle fullscreen with F and exit with Escape. F is ignored in editable fields and with command modifiers; hidden map/market views do not handle it. This is local wrapper behavior, with no host bridge contract change. Deployed UI artifacts that bundle ScalingWrapper need republishing to adopt the shortcuts; old artifacts remain compatible.

The table's Map and Board views use Game Client camera overpan: freely in the paned layout, and for focus only below the paned breakpoint, where the zoomed map must stop at its edge to hand swipes to the stacked page. The historical map dialog overpans freely. The Market view and the standalone MapViewer keep hard edges. TOP and 1889 UI artifacts must be republished to adopt it.

Verification: in the paned layout, zoom one step and drag an edge hex to the viewport centre. Below the breakpoint, the same drag stops at the edge and continues as a page swipe, while a location icon or board-area focus centres an edge hex and a drag back inward cannot then regrow the gap. Full screen and the historical map dialog drag to the centre at either width. Manual.

### Market tokens

StockMarketScene renders title-owned company tokens in canonical market stacks. A single token is centered; two or more are separated vertically and shifted against the cell's right edge so they clear the price at the upper left. Larger stacks use the available cell height before overlapping, with the first company in the stored stack above later arrivals. Hovering or focusing a crowded cell spreads the stack into fully visible tokens above neighboring cells, centered on the stack's own position and bounded by the rectangular board. A hover hit region keeps the spread reachable across gaps. Pointer exit, focus exit, Escape, or a visible-state update closes it. Hover offsets animate locally on inner wrappers and respect reduced motion.

Each mounted scene subscribes through MarketAnimationSource. Its caller supplies a market projection; the adapter registers one GameSession listener and forwards the original action and AnimationContext. The scene does not depend on a finance-example state class. Market tokens retain company-keyed DOM elements across cell changes. The shared AnimationContext owns committed movement, stack repositioning, and marker entry/exit; target stack z-order is applied before motion. Transient render entries cover the union of from/to markers for one replayed action, then settle to that action's destination, unless a newer market was published while they moved, such as a view switch, which the markers already follow. New markers fade in at their destination and departing markers fade out. Action moves take 300ms; actionless Undo/history take 180ms, reduced motion takes zero. Hidden scenes skip animation; silent restoration uses canonical props. Teardown removes the listener, kills its registered element tweens, and clears refs. No game/session host bridge shape changes are introduced.

### Zig-zag markets

A linear market may print as a zig-zag (1862): consecutive spaces alternate between two
rows, each starting half a space along from the last, so every space overlaps half of
each neighbour in the other row. The chart lays the spaces out (`zigzag` on
`createLinearStockMarketSpaces`) and the title's market cell sets the step between
columns (`MarketCellDimensions.step`); space ids and moves stay those of the linear
track. No edge arrows show, as each move goes to the next column.

### Train certificates of several trains

A train certificate holding several trains (`trainsPerCertificate`, 1839's 2×L2+) is named by its
count, `2×L2+`, wherever it is bought, offered or listed: the depot and phase chart, the buy
buttons, a purchase in progress and history. A company's holding shows one badge per certificate,
on its card, in the operating order and in the spreadsheet; the run panel lists its trains one by
one, since each runs its own route.

### Players who left

A player who left the game is marked on their card beside their name, in the header's own ink
dimmed: Bankrupt, or the title's word for how they left (`playerLeftStatus`, 1839's Conceded).

### Watermark

A title may print large words in an empty part of its board (`watermark`), such as 1839's
PROTOTYPE, in a strong red, taking no pointer: on the board, horizontal across an area it names
(1839's between the local market and the map's north); on the map alone, as the Map tab draws it,
along a line beside the map (1839's empty north-west).

### Closed sides

Borders no track crosses (impassable and barrier) draw with round ends, so those meeting at a
corner join as one line, and over the track joining hexes, as where a board prints track under
one (1839's Leeuwarden). Other borders keep their own ends and stay under the track.

### Boxed revenue notes

A hex that prints how it pays rather than a value shows that note boxed where its revenue would
stand (`revenueBox`), on several lines where it is long and at a point of the title's choosing
where an off-board spans hexes, as 1839's Ruhrgebied: "Largest stop / 2× off-board".

### Closed companies in the operating order

The operating order strips and the operating-order view show the round's order without closed
companies: one that closes during the round, such as a company nationalized after it ran (1839),
leaves the order at once; its history still records its turn.

### Reserved homes on the map

A reservation draws its company's faded token in a free space of its city. A reservation for a
hex rather than a city (`hexReservations`, as 1839's homes) takes a city with a space still free
once the reservations before it have theirs, so two homes on a hex of two cities both show. Where
no space is empty but a neutral station its company may replace stands in one (1839's government
stations), the reservation is a small token on that station's edge, which keeps its own token. A
start that takes several home hexes shows each as it is picked.

### Private card colours and sale state

A title may give each private the colour its card prints in (`privateColors`, 1839's yellow to
red): the card's header takes that colour, its text black or white to read on it, wherever the card
is drawn, except on a closed private's card. A card on sale shows its price and the sale's controls
and no "Not sold"; a card no one holds outside a sale says "Not sold", or the title's reason it
cannot be bought (`privateOffSale`, such as 1839's "From Crédit Mobilier in dark brown"). A card
with nothing to say below its text has no footer.

### Market sections

A title with more than one market (1839's of majors and of locals) lays each on rows of its own
in the one chart and names them (`marketSections`). Each section draws under its name, with a gap
from the section above, its columns aligned with the rest; marker stacks, hover expansion and
moves are as on one market.

### Market zones

A title may name the meaning of its market colours (1817's liquidation, acquisition, par
and safe par). Each such cell's accessible name adds the zone's name and its hover text
gives the name and explanation. The Market tab lists the zones below the market as a legend
with a colour swatch, name and explanation, wrapping to the pane's width; the Board view's
market inset has no legend.

### Tile manifest

Tiles follows Spreadsheet in the table tabs. Colored filter pills select one color or All; remaining tile faces render in an unframed grid with their available count, omitting exhausted faces. The filter is local browsing state and persists across tab switches and visible game-state updates. Counts follow the displayed canonical inventory in live play, history, Undo and restoration; an uncommitted tile preview does not consume stock. The manifest includes future-phase tiles and does not imply that a displayed tile is currently legal to lay. Layout and orientation come from the title's map presentation. It creates no actions and does not affect map selection.

### Ownership spreadsheet

The tab menu's Rows choice, Players or Companies, switches the axes for Current
ownership at every screen width. It is one of the tab's settings (see Tab settings). The
period toggle and the Unstarted switch occupy a compact full-width strip directly below the
table tabs, centered over the visible sheet even when its contents scroll horizontally. The
Unstarted switch, shown when a company can be started, adds the companies on offer after the
others. A Not started cell whose company the acting player can start reads **Start** or
**Auction** and opens the start popover.

Spreadsheet shows open share companies against players in seat order, rotated so the viewer's own seat comes first; spectators see the unrotated seat order. Titles whose stock round rules use pass order instead open with players in turn order, the order of their player cards. Companies appear in start order, followed by title-included companies, so TOP lists PEIR last; PEIR has no market value and so also sorts last by Value. Neither order follows priority deal or market movement. Direct share counts appear at each intersection and subdued zeros. For title-numbered shares, each player cell follows the count with the player's certificate numbers in ascending order in muted parentheses, such as `2 (2,5)`; a president badge sits between them. The count stays centered in its cell, and the column widens to fit the numbers. Counts follow the displayed state through actions, history and Undo. It does not aggregate a controlled company's shares into a player's holdings. During the acting player's stock turn, a Market or Treasury share cell with a legal player purchase opens a small confirmation showing the certificate's share count, company token, and exact price. A legal Union Bank purchase adds a centered "As Bank" button below Yes and No, with any contribution owed by its player owner; Yes buys for the player. A holding cell with a legal sale opens a confirmation asking to sell the company token's share or shares, using the singular when only one share can be sold. If only one share can be sold, the popover shows its proceeds and Yes/No; otherwise it lists each legal amount with its proceeds and a No button. Confirming commits one purchase or sale through the Stock Module. No, Escape, and clicking outside dismiss without an action. Ineligible cells and History View remain read-only. The pending choice is local to the popover and does not consume Back or Undo.

Title-selected corporate owners follow their controlling player in the ownership matrix. In Player view, each corporate row is indented, with a down-and-right connector from the controlling player's color dot. Company view preserves that owner order as columns, with a continuous horizontal connector across the player and corporate column boundary and vertically aligned header labels. Control comes from the shared controlling-owner calculation, including corporate control chains; uncontrolled corporate owners remain after the players, without a connector. Titles without corporate portfolios, including 1889, retain their player order. TOP's Union Bank remains a separate owner with its own shares and financial values; this grouping never aggregates its holdings into the player. The order and connector follow the displayed state through control changes, history and Undo. TOP explicitly marks Union Bank's net worth as included in its controlling player's total: both orientations use lighter text, an asterisk, and a matching footnote. This treatment is title-selected rather than assumed for all corporate holdings. Treasury shows each row company's own shares; Market counts shares in the title-supplied market pool only, less any shorts that pool holds.

A company no one has started appears once a player or another company holds a share of it, such as 1828's PRR share from the Camden & Amboy. These companies follow every other company in charter order, however the companies are sorted. Their token and name are faded, their par is blank, and one muted "Not started" cell takes the place of all their company statistics, read upwards in Player view. Their share counts keep full strength. A title-included company such as PEIR keeps its ordinary cells before it starts, showing a dash for a statistic it lacks and sorting last by it.

Verification: in the 1828 harness, load the Merger scenario and check PRR in both orientations, sorted and unsorted, and its card with the Unstarted switch on.

A title may add company statistics after Last run (1817's Size and Loans), as rows in Player view and columns in Company view. They sort like the shared statistics. Company details show a title's company facts after loans (1817's size, interest owed, stations still owed and closing zone).

The label column is only as wide as its content; when the sheet fills its pane, the spare width goes to the data columns. The spreadsheet uses compact row spacing and container-responsive company names: full above 800px, title-supplied short names through 800px, initials through 560px. Accessible row headers retain full company names at every width; resizing changes no ownership or selection.

The Rows choice transposes the same ownership matrix. Player view uses companies as columns and players, corporate owners, Treasury and Market as rows, preserving their order and counts. The chosen view persists across tab switches and state updates, and creates no game action.

Cash, shares, certs/limit and net worth appear after ownership, as rows in Company view and columns in Player view. They use the same displayed-state valuation and certificate rules as player panels. Union Bank has cash, net worth and shares; certificate limits do not apply to it. Treasury and Market leave these owner-level statistics empty. Pass-order titles put a Pass statistic before Cash: blank until a player passes in the current stock round, then the player's place in the round's pass order (1, 2, …). A player who acts again after passing leaves the pass order, and later passers move up, as the player cards' Next positions do. Pass is blank outside stock rounds and for every non-player owner.

The corner header is a split header: a short line from top left to bottom right runs the cell's full height between the two axis names, with the row axis on its left and the column axis on its right, both aligned with the other column headers, so it reads Player / Company in Player view and Company / Player in Company view. The line is a partial split, not corner to corner, and the cell clips it to its top and bottom edges. Player is a sort button in both orientations that orders players by the turn manager's current turn order. During a stock round this is the round's order, which doesn't change as players pass. Player Pass, Cash, Shares, Certs and Net worth headers, and company Value, Cash and Last run headers, sort their axis when clicked, in either orientation. Player toggles turn order on and off, showing an up arrow while on; it starts on in pass-order titles. Every other header cycles descending, ascending, then back to the static order, which in pass-order titles is turn order; only toggling Player off shows their seat order. Pass sorts ascending first, with players who have not passed last. Clicking another header on the same axis replaces that axis's sort and starts it in that header's first direction. Players and companies sort independently. Certs sort by certificate count. Corporate owners stay directly after their controlling player; uncontrolled corporate owners, Market, Treasury and Exchange stay after the players. Companies without a value or run sort last in either direction. Tied values keep the static order, except Value ties, which keep stock-market operating order in both directions. A small triangle beside the active header's label shows the direction; unsorted headers show no arrow and keep their normal alignment, and the label shifts to make room when the arrow appears. Every sortable label carries a faint dotted underline, which non-sortable headers lack. On devices with hover, hovering an unsorted sortable header makes the underline solid and shows a faint arrow for the direction its first click applies, in the active arrow's place, without shifting the label. In the corner, Player's arrow clears the split line. The arrow sits after column-header labels and before right-aligned row-header labels. Sorting is local browsing state that persists across axis swaps, tab switches and displayed-state updates, re-sorting as values change, and creates no game action.

### Company card trades

On a Companies or Entities card the choices open at the bottom of the card, one card at a time, with Buy and Sell side by side when they fit; on an operating-order card they open in a popover. The rest of this section describes the choices in either place, and the popover's placing for operating-order cards.

During the acting player's stock turn, a live company card (Companies tab, Entities tab or operating order) whose company the player can buy or sell shows a small **Buy**, **Sell** or **Buy · Sell** button at the right under its owners, so its Owners heading keeps the Unfloated or Sold out status on one line with it, its border takes the focus colour on hover, and the pointer becomes a hand. Clicking anywhere on the card except its own buttons and links, or activating that button, opens the choices. The popover stands beside the card: to its right when it fits, else to its left, else over the card; it is centred on the click's height and kept inside the viewport. The popover's heading is the company token and name only. A Buy line has one chip per distinct offer: a pool, the company's treasury or another holder, with a separate chip for a numbered share, a president's certificate or a certificate of another size, which carry a note such as `#3` or `2 shares · President`. Market comes first. Each chip shows its source and price. When a company the player controls may also buy, a Me / initials toggle above the chips chooses the buyer; a chip that buyer cannot buy is disabled, and a company purchase shows what the player pays as `you + $N`. A Sell line per seller (`Sell`, or `Sell` and the company's initials for a company seller) has one chip per legal amount, labelled by the bare number of shares and its proceeds; chips wrap. One press on a chip commits one purchase or sale through the Stock Module, closes the popover and leaves the stock menu as it was. The choices take focus when they open; Escape within them and clicking the card or its button again dismiss them without an action, returning focus to the button. Clicking outside also dismisses the popover, and opening another card's choices or start closes a card's. The open choices are local to the table, do not consume Undo, close when the displayed state changes, and are hidden while the company cannot be traded. Read-only cards, such as the Lightbox from the players panel, show no button and open nothing.

An unstarted company's card, shown by the Companies tab's Unstarted switch, lists its owners in the rows a started card uses, without the Owners heading, once a player or another company holds a share of it.

With the Companies tab's Unstarted switch on, an unstarted company's card that the acting player can start shows a small **Start** button at the right of its home line, or **Auction** for a company the title auctions, with the same hover border and hand pointer. Clicking anywhere on the card except its own buttons and place links, or activating that button, opens the start at the bottom of the card; a Start cell of the spreadsheet opens it in a popover, placed as the trade popover is. It does not otherwise touch the action area, except that an open Start or Auction menu closes, since it would show the same start a second time. The popover is headed by the company token and name, which the card already shows. A Me / initials toggle heads either when a company the player controls may also start it; the player is chosen first, and switching keeps a home already chosen. A company whose president places its home first says so, and its offered cities are highlighted on the map: presses on the map leave it open, and the press on a city chooses the home. It then shows the same choices as the Start menu, from the same component: the chosen home and its cost, the title's start notes, share-size and president's-certificate toggles, one chip per starting price with its cost and the amount to float, and after a price the title's own options. One press on a price, or on the last option, records the StartCompany action; the controls stay, disabled, while it is sent. An auctioned company shows its home, then the opening-bid control and Bid. Either is the face of the Stock Module's start selection (or the Company Auction Module's opening), so the company is staged as soon as it opens. When the board is in view beside the card, choosing it frames its home there as a Start-menu choice does. What is open is held by the table rather than the card. Opening it takes the focus. Escape (unless another dialog or popover is open, or the key was already handled), clicking the card or its button again, and an outside click dismiss it and drop the staged company, returning focus to where it was; an outside click acts only after its own target has, so Undo or a stock menu drops the start itself rather than finding it already gone, and Undo never reaches a committed action. Undo, a stock menu choice, a displayed-state change or the committed action close it for good: staging the same company later from the Start menu opens nothing on its card. The stock round's Pass drops a start left open on a card, so it never blocks the pass. Only while its own start is shown does a card keep the focus border and report its button expanded. When the start awaits a home, or hexes of the title's choice such as an 1839 local's two homes, and no board is in view beside the card, as in the tabbed layout phones use, the press opens nothing there: the table brings the map forward and the action area, which sits above it, shows the same heading and choices in place of the turn's actions until the start is made or dropped. A start needing only a price stays on the card and leaves the map where it is. The board's visibility is read at the press, so a layout showing the board beside the Companies tab keeps the start there. Cards of companies the player cannot start now, and every card while processing or in History View, show no button and open nothing.

### Operating-round financial history

Spreadsheet's Current / Income toggle switches to chronological OR rows with player or company columns. Company view shows finalized train revenue before distribution; Player view shows dividend/private-income receipts and recorded net worth. Unfinished or partial rounds carry an asterisk explained below the table. Historical company names remain available after closure. Only the displayed action prefix is read, without moving the history cursor. Current, Player income, and Company payouts are separate left-aligned view choices. Player columns use the same viewer-rotated seat order as Current, without its sort. The axes button applies only to Current; its saved family preference defaults to Player. Company payout values open their recorded run in the historical map modal; withheld runs are red.

Income calculation receives only visible context actions; it does not read or reconstruct game states.

Current ownership cells show the shared President badge for the company's canonical president in either orientation. Corporate presidencies are marked in that company's cell (such as Union Bank), never its controlling player's cell. A company in receivership has its badge in the Market cell, and on the Market row of its company card, because the president's certificate lies there; the cell keeps it while the shares are on offer. The card has no other mark of receivership. Share numbers stay centered independently of the badge. The visible top of the P aligns with the top of the share number.

Where a title has an IPO pool, a Par line sits between the owners and the IPO: a row in Player view and a column in Company view, ruled off by the stronger divider on both sides like Value. It shows a company's par, the price of an IPO share, only while that company is started, not closed and has shares in the IPO; other companies show a dash. The line is absent when no company has IPO shares for sale, and for titles whose price presentation hides par. A title may retire a company's par (`parRetired`, an 1828 system's par marker having left the market), and that company then shows none: a dash on this line and no par on its company card. Its blank intersections with owner statistics carry the pool divider once, on the Par line. Par is not a sort header.

Where a title has a reserved exchange pool, Exchange appears immediately before Treasury in either orientation. The owners/pools divider precedes Exchange, and its financial-summary cells are dashes. Counts come from the supplied exchange pool and follow visible state and Undo.

Operating pills always render as detailed chips. The Tokens only / Detailed chips control is removed for now; the table ignores the stored display preference.

Company cash follows Market, separated by the same stronger divider as the ownership pools. It is a column in Company view and a row in Player view, sourced from displayed company cash accounts. Intersections with owner statistics are not applicable and show dashes.

During TOP offer bidding the action panel shows the lot/value, current bid if present, next bidder, a minus/amount/plus control, Bid and Pass. Increment and affordability come from the auction model; disabled controls prevent stepping below the legal minimum or above available cash. Initial amount is the minimum without a staged selection. Amount changes use the session selection; Bid commits through the session and Pass clears the selection before passing. The next turn resets to its legal minimum through the normal session lifecycle. The bidding controls replace the prototype pile/award summaries in the table only.

Every minus/amount/plus control (offer, selection, waterfall, company and 1817 acquisition bids) shows the amount as a number field in the title's currency, so a bid can be typed as well as stepped. A typed number becomes the staged amount at once; the field keeps the player's text until they step, bid or pass, and Bid (or Enter in the field) is enabled only while the caller allows the amount and the field reads exactly the amount Bid would send, so a blank field or a value the auction replaces with its minimum cannot bid a hidden amount. The steppers move from the staged amount and stay bounded by the auction model.

During a waterfall opening auction (1830, 1889, 1832) the action panel lists every private in waterfall order: action, private abbreviation or token with name, income, price and bids. Won privates stay in the table, muted and without an action: the price is what the winner paid, with the face value struck through when they paid less, and the Bids column names the winner beside their colour dot. A row offers Buy when its lot can only be bought (`buyOnlyLotIds`): the first remaining lot, or, where lots of one price form a row (1828), the one lot without a bid in the cheapest row still selling once every other lot of that row has a bid. Buy commits through the session in one step at the current price without staging a selection, discarding any staged bid; a discounted price shows the face value struck through. Other remaining rows offer Bid, which stages a manual bid selection at the model's legal minimum. The staged row loses its Bid button and opens as a rounded card: the row, then an inset strip spanning the table with the minus/amount/plus control, Bid, and the player's cash available after reservations and any amount reserved, all centered. There is no Back: choosing Bid on another row replaces the staged lot, Buy and Pass discard it, and Undo clears it before undoing committed actions. Beside the table the turn column shows the same cash figures while no bid is staged, and Pass. Reserved bids appear as player-colour dots with amounts, highest first, with the viewer's own bid emphasised; names are available to assistive technology and on hover. Rows open the standard PrivateCard popover like offer rows, excluding the action button. The Bids column has a fixed width only in wide panels so reservations do not shift the table. Below 720px of panel width the turn column moves beneath the table and its text and Pass center horizontally. At 420px or less the table keeps within the panel: income drops its "/ OR" suffix and a winner shows only as a dot, named on hover and to assistive technology.

When reserved bids contest a private, the table stays in place without its action column, cash summary or Pass, and the contested row opens as the rounded card. Its strip shows the high bidder and the high bid; the player whose turn it is also gets the minus/amount/plus control, starting at the legal minimum, with Bid and Pass. Bid commits through the session and Pass clears any staged amount before passing. Waiting players and spectators see only the figures. There is no separate bidding card. The prototype waterfall panel remains only in the prototype table.

An auction sold in rows of one printed price (`priceRows`, 1828) groups the same table into one outlined box per price, cheapest first, with space between the boxes, and drops the Price column. The row now selling has a gold outline, with a hint for what its state allows: **Last one without a bid can be bought**, **Can be bought, not bid on**, or **Being auctioned**. Later rows read **Bids only for now**. While a private is being auctioned, its row is the outlined one, whichever row that is, and no other row carries a hint. A title's `privateStatus` replaces a private's income figure, as 1828's C&P prints **$Variable / $15**. A sold row loses its box and shrinks to one muted line of each private's initials, winner dot and price paid. A private with a bid offers **Raise** instead of **Bid**, and **Buy** is filled gold. Cash and Pass stay in view while the list scrolls.

PrivateCard is the shared name/value/income/description presentation for private popovers and the auctioned lot on the action panel's left. Numeric facts are supplied by callers, omitted when inapplicable, and never inferred from descriptions. Popover placement, dismissal and animation remain owned by PrivateDescription.

Construction picker and confirmation controls render in ScalingWrapper's unscaled viewport overlay, inside the fullscreen stacking context. They measure that same viewport for arc fitting and screen-to-local coordinates in either mode; fullscreen does not remount the picker or change selection/animation ownership. Other games can omit the additive overlay snippet. This changes no host bridge contract; TOP and 1889 UI artifacts must be republished to adopt it, with no logic or site publication required.

During an offer-pile opening auction, each player's card lists their remaining auction lot immediately after finances, with names and face values in the same order as the offer panel. The currently offered item remains in its pile until awarded; awards remove it, Undo restores it, and completed auctions hide this section. Corporate portfolios and titles without player-assigned offer piles do not invent auction lots. During a waterfall auction, the same position lists a player's reserved and contested bids as Bids, in waterfall order with bid amounts; it is hidden for players without bids.

Auction-lot rows open the standard PrivateCard popover when clicked anywhere, including the value. Share-specific descriptions are supplied by the title; private descriptions reuse their existing data. Popovers retain the usual viewport fitting and click-away dismissal.

Empty Ownership sections are hidden only while an opening auction is incomplete (offer-pile or waterfall). Nonempty ownership remains visible during auctions, and ordinary play retains the empty None display.

Title-supplied numbered share names enable indented number/name rows under the owning company's row. These companies appear last in portfolios (PEIR for TOP); ordinary holdings keep descending ownership order. Only active certificates owned by that portfolio appear, so purchases, exchanges and Undo update the list without local tracking.

Company names and tokens in portfolio ownership rows focus the Map tab on all of that company's placed stations. The bounds include roughly two surrounding hexes on each side to preserve track context even for a single station. Clicking the same company again fits the full map. Focus is camera-only, creates no selection/action and does not alter construction selections. A title may exclude special companies (TOP's PEIR); companies without placed stations have no focus interaction. Existing operating-order chip expansion remains independent.

Below the pane layout (under 1024px), where the map is in the stacked tabs or off-screen beside the sidebar, each ownership holding opens that company's card instead: the whole holding is the target, a numbered-share company's holding includes its share rows, and the token and name buttons remain its keyboard targets. Every holding opens its card, including companies without stations and TOP's PEIR. The card is the one the Companies view draws, centred over a dimmed full-screen mask, and scrolls when taller than the viewport. It is read-only: a tap or click on the card or the mask, or Escape, closes it, while a drag scrolls it. It follows the displayed state, creates no selection or action, leaves the map's camera alone, and closes when the pane layout starts.

A title may associate a numbered share with a map location. In the pane layout, clicking that share's number/name focuses its location with the same context padding as company station focus; clicking again fits the map. TOP maps PEIR rights to their railway's printed home location, even before that railway forms. PEIR's aggregate ownership row has no map focus.

The table's stock-round panel starts with legal Buy/Sell/Start/Pass-or-Finish options. Stock action and sale-company navigation use manual stagedSelection entries in the session, while company starts retain their existing company/price stages. Back/Undo pop selection decisions before reversing committed actions; state transitions clear the menu, except that a purchase the same player's turn may follow with another, such as 1830's brown-zone shares, reopens Buy for the same buyer as an auto-sourced stage with a "You may buy another [company] share this turn." hint, which Undo skips to reverse the purchase. Buy choices preserve purchaser, pool, certificate size/presidency and numbered identity, combining only equivalent ordinary certificates. Selecting a purchase commits it directly. Start selects company then legal par price and commits; sales select company and quantity, retain ordered multi-company batches, and commit with Sell. Private exchanges have no stock menu: they are made from the private-powers strip beneath the stock action strip. No automatic selection effects or UI-constructed Actions are introduced.

Company focus also works before home-station placement: if there are no placed stations, use that company's canonical station reservations, or the home its title shows without reserving it (`unreservedHomes`), even in a full city. The same target helper controls button availability and camera framing. Once stations are placed their actual locations take precedence.

Title-specific stock actions can contribute menu entries without dependencies from shared UI to games. TOP's Split entry requires an eligible parent, an available branch and current split permission. Selecting it records a manual split-action stage; only then is the branch-split editor shown. Back and Undo unwind allocation, price, branch, parent and finally the menu entry. No branch-split panel appears alongside unrelated stock decisions.

The operating-order section is omitted when its current/prospective company list is empty, including its label and display controls.

Each offered auction is one stable history card keyed by its offer action. The card lists the offer, chronological bids/passes and the recorded award, while cards remain newest first. Its lines navigate to the corresponding action; Undo and visible history prefixes rebuild the card rather than maintaining a separate mutable log. Waterfall auction events retain ordinary history until their distinct grouping is designed. Private-card monetary headers place Income left and Value right.

## Scrolling round history

History follows the player’s selected order, defaulting to newest last. Each opening auction, stock round, and
operating round has a full-width, 36px-minimum divider at its chronological
beginning. Bold expanded round names, phase labels, stronger phase colors, and
dark top/bottom borders separate rounds. Phase changes within a round retain
fixed 45° color segments. Dividers stick within their own round and scroll away
at its boundary; no stacks, combined tabs, or reserved end space remain.
The dividers are headings, not navigation controls.

The history list and grouping use the same visible history context. Round identity
comes from recorded stock/operating state patches, including prepared partial
games. History navigation remains in the existing controls, while track/run
labels retain historical-map inspection.

The family round-sequence survey includes variable operating-set lengths,
consecutive stock rounds, inserted special rounds, and nonstandard calendars.
The layout only knows round identities, not alternation or fixed set length.
The current state-to-round adapter supports the implemented auction, SR, and OR
states; titles with special rounds will supply their own identities rather than
having their events guessed from player action names.

Each round segment uses title-supplied phase colors and the phases recorded in
its state patches, including automatic phase changes. Muted backgrounds retain
dark, high-contrast labels. A corner-to-corner diagonal hard split shows successive distinct colors
when a round spans phases; adjacent phases sharing a color use one fill. Phase
colors are independent of train identity in the shared interface: the initial
titles explicitly reuse their train palettes. The phase/round survey includes
exports and other automatic triggers, delayed phase effects, and round counts
fixed before a phase changes; header colors do not infer or alter that schedule.

Round interstitials retain square ends; no combined segment geometry is used.

## Compact history groups

Round contents use a light ledger: stock-turn actors share the first action line,
company operations have a token header, and consecutive stock passes share a row. Stock-turn player names appear inline before the first action, using the full available width and natural wrapping rather than a fixed name column; long unbroken names wrap without hiding action details.
Groups follow the selected history order, with events chronological inside each turn or operation. Consecutive stock passes represent separate turns, so their individual rows also follow the selected history order. Recorded
turn completion ends a group even if the same player acts next. A funding sale's
company identifies the shares sold, not the operating company; it remains with
that company's funding sequence. Actor changes within an operation remain visible.
The System takes a company in receivership's automatic steps with no player, so their rows name
no actor; the train it buys and the earnings it withholds also say in their detail that they
were automatic because the company has no president. A choice a player makes for a company in receivership still names them.
An operation's header names who finished it, the controlling player while it is under way, and
no one when the System finished it with no player. The operation in which its
president goes bankrupt keeps that president in its header, including when a new president or
a receiver finishes it, and so does an operation that ends with the company closing. An Action
recorded with a player keeps that credit.

Summaries use processed action outcomes for money, dividends, purchases, phase
changes and rusting. Bookkeeping finish steps are omitted from the displayed history. Stock actions
and their consequences are visible directly with no disclosure control; operating
Details exposes route and tile information. Meaningful events remain individually
clickable. The original action identities are preserved; no grouped
Action is synthesized. Offered auctions retain their existing grouping and action
navigation with lighter borders and tighter event spacing. Title-local descriptions
handle unique procedures such as branch splits, and shared views receive company
name variants rather than depending on title modules.

This presentation builds on the family survey of operating sequences, interrupted
procedures, treasury funding, dividends, private powers and auction variations.
The common UI supports both initial titles' stock/operating actions and waterfall
bid descriptions; offered auctions and reserved bids retain their distinct rules.
Grouping does not infer that every companyId denotes the operator or that a phase
change terminates an operation. Future title-specific actions retain an individually
accessible description until a title supplies their concise summary. Details are
local disclosure state; history navigation continues through the existing Game
Session interface. No game-state animation or new read-bookmark contract is added.

Stock prices read inline ("Bought 1 Summerside for $73"), and pass entries put the
player before "passed". Sale settlement metadata supplies market-price changes
and named presidency transfers. Operating-order notices use the recorded order
before/after each action, including indexed array patches, so fixed order remains
fixed until a recorded change. Initial order, new round order, and emergency
funding reorders are shown with the actual company sequence; a stock-price move
alone does not imply that the current OR reordered. Disclosure buttons only appear
when additional route/tile detail exists.

Phase changes that change the title-provided phase color highlight their history row with the new color and explicitly name the old and new colors. Phase changes within the same color retain ordinary event styling. This uses each title’s phase palette, independent of its phase identifiers or operating-round count.

Recorded operating-order changes use token diagrams. Reorders show only each relocated company’s faded old position, solid new position, and intervening companies, connected by a low static overhead arrow. The diagram has no visible “Operating order” label; its accessible description retains the movement meaning. Multiple relocations use successive minimal moves; new orders with changed membership show the resulting token row. The diagram derives solely from the recorded before/after order and remains identical during replay or restoration; it does not animate game state.

Stock sales select one company and a share quantity per committed action. Selecting another company replaces the uncommitted selection; there is no sale basket or reorder control. Separate sales retain separate market settlement, presidency consequences, history and Undo steps. Family review: stock-transaction ordering and market behavior (including 1870’s intervening price-protection decision) favor company-scoped player decisions; multi-company disposal calculations remain available internally for financial projections, not as a stock-round action.

Emergency train funding raises each contributor’s required cash through ordered company sales before transferring their contribution once. Existing company cash and treasury issuance still reduce the shortfall first. TOP’s Union Bank and its controlling owner remain separate ordered funding sources; 1889’s compulsory ownership sales still precede contribution. If a source cannot fully cover the shortfall after exhausting legal sales, its cash is used before advancing to the next source or bankruptcy.

Operation headers stack the player name immediately below the company name beside the token. Before a contributor’s first emergency sale, history shows their recorded required contribution as “President owes $N”; any cash shortfall is appended as “and is short $N”. The actual single transfer remains a later “President contributed $N” entry. This obligation is recorded before the sale, rather than inferred from a later action.

Company operation history uses a cash ledger: opening cash at the right of its header, signed company cash deltas aligned right (negative red, positive black), and closing cash in its footer. Amounts are reconstructed from canonical cash undo patches, including automatic cash events, not inferred from nominal revenue or prices. Train revenue and per-share dividends remain informational amounts in the action text; president share-sale proceeds stay inline and are excluded from company cash. Supplemental action details are shown inline without a Details control. The closing balance has a short rule over its amount, separate from the operation group divider. The move arrowhead touches the destination token. Family review: treasury dividends, retained/half-paid earnings, private income, negotiated transactions and indirect funding can differ across titles; owner-specific balance deltas accommodate those differences without assuming revenue enters company cash.

Company operation and offered-auction history headers share the same compact padding and corner treatment. Operation headers contain the token, company name, controlling player's name and starting cash, with a 15% tint of that player's color over the theme surface. Automatic turn-start records have no player attribution because the next controller becomes active only after the action applies. Completed turns use the recorded finishing action to identify that player; an unfinished turn uses the controller in the selected history state. Auction headers identify the offering player and item. History cards and round interstitials share a 5px vertical gap, with no extra round-list padding. Both groups have a subtle 1px card border and slightly rounded 5px outer corners, without an additional outer divider. Track-lay history shows location and cash cost, without a tile identifier/rotation description.

SR/OR interstitial backgrounds use the active phase’s train-color mapping, including split backgrounds for changes within the round. Phase-change entries separately compare the title’s available tile colors and explicitly announce newly unlocked colors (“green tiles now available”). These are distinct inputs even when their colors coincide in TOP and 1889.

An operating round divider places the recorded company order after its title, before the phase, when the whole order fits. Otherwise the whole order sits on a second line; title and phase remain aligned on the first line. The order no longer repeats as an action row. Both history sort directions use the same divider layout.

Train palettes use title-owned hex colors, separate from tile colors. TOP uses its ten train-roster colors (including blue 2+, cyan 3+, and red 7); badges select contrasting text and SR/OR bands tint those same colors. The final company cash balance appears as an amount only, with a short rule above it, when at least one action adjusted company cash. Operations with no cash adjustments omit both; offsetting adjustments still show the final balance. Full dividend distributions are labeled “Paid out”.

During a live, actionable RunningTrains step, the table starts client-side
autorouting in a title-owned Web Worker. Its state-tagged result is an automatic
transient preview owned by EighteenXXSession. It renders paths on the map
and per-train income in the action panel, using matching route colors and the
title's train badges. The panel has one Run trains action. Trains with no run
display zero income; an empty fleet can submit an empty run. Pending and failed
calculation states do not offer submission.

A title whose rules let a director run for less than the most (1862, §7.8) turns
on drawn routes with `TitlePresentation.manualRoutes`; a company it refuses, such
as one in receivership, runs the best routes found. Tapping a train's row starts
a draft from the best run and chooses that train; tapping it again lets it go.
Tapping a stop joins it to the chosen train's route along the fewest legal paths,
from the route's end or else its start; tapping a stop already on the route cuts
the route back to end there, or drops its last stretch when it ends there, and a
lone start goes. A tapped piece of track takes the route along it to the next
stop, and a hex holding one stop names it. The table and map show the drawn run
as the logic would pay it, with a hint naming the chosen train; a run that
cannot run shows why and disables Run trains, which otherwise submits the drawn
routes as the one `RunTrains` Action. The drawing is one staged choice however many
taps made it: each tap replaces it, so a single Undo drops it and the best run found
shows again, and only then does Undo reach the last committed Action. While the run
has been changed, an Auto button beside Run trains does the same. A ✕ beside the chosen
train's row empties that train's route alone, keeping the train chosen so the next
stop tapped starts its route again; it sits outside the table so the income column
keeps its alignment.

Where the title lets a train run by a stop (`RouteRules.stopOptional`, 1860's small
stations and halts), each such stop along the chosen train's route is a switch row under
the train's row, named for its place and kind ("Cowes halt"), on while the train may call
there. Turning it off passes the stop (`TrainRoute.passedStops`), leaving its share of the
train's numbers to the stops it still calls at; a stop left on that the numbers leave no
room for says "no room". A switch is part of the drawing, so the same single Undo drops
it; a redrawn route keeps passing the stops it still runs by.

Where a title offers subsidy levels (`TitlePresentation.subsidyLevels`, 1860's halts), a
director who may draw routes is offered, once the best run is found, every level of subsidy
the run can earn. A one-line button under Auto and Run trains names the level shown (its
count, revenue + subsidy, and what it costs against the best run) and opens the levels in a
popover over the panel, below the button where there is more room and above it otherwise, so
the list takes no room in the panel however long it runs. The popover is a menu
(`role="menu"`) of one row per level, each a `menuitemradio`: the count the title names
(halts), the revenue, the subsidy, and what it costs against the best run in all: "Best"
with that total, "Same", "£10 less", or "£10 more" where the best run was not proved. The
first row earns most revenue and each next one most revenue with more subsidy than the last;
the shown run's row is checked, marked ✓ and bold, and the menu opens with focus on it;
arrow keys, Home and End move between rows, Enter or a tap chooses, and Escape closes. The
button says "Choose a level" for a drawn run that is none of them. Choosing a row closes the
popover and draws that level's run, its routes and the stops they pass, as the drawing, so
one Undo drops it and the best run shows again, as does choosing the best run's row; the
pass switches then refine it. A position with one level shows no list. A level the search
could not prove says "best found", and a list the search could not finish, for time or
memory, says a run paying more may exist. The levels come from a second request to the
table's solver worker, sent after the best run's and dropped with it on a visible-state
change; a failed one leaves the list out.

Where routes share a piece of track (1862 trains may share), the piece splits into
one narrower lane per route across a band a little wider than one route, lanes
taken in route order so they keep their order from piece to piece. Where a piece
meets a hex side, lanes are measured one way along that side, so they meet their
continuation in the next hex; a piece whose two sides disagree crosses its lanes
over midway. An off-board spike that routes share splits the same way. While a
train is chosen, its route draws over the others in its lane, and the others are
greyed, kept opaque so the board needs no offscreen layer. A drawn route with only
its start outlines that stop in the route's colour. A route's colour follows its
train's place in the company's trains, in the train table and on the map alike.

The worker is canceled on visible-state transition, history navigation or panel
teardown; stale replies cannot publish a preview. Before publishing, the session
validates routes against that same canonical state. Automatic previews take
precedence over company-network focus, including an empty route result. Only
Run trains commits a Game Action. Undo skips this automatic preview and undoes
the last committed action; returning to RunningTrains calculates a new preview.
Recorded route results continue to render after submission and during history.
The game table never substitutes reachable-track overlays when there is no train
run to display, including on the finished map. Reachable-track inspection remains
a separate control in the prototype logic workbench.
The logic workbench retains its independent manual editor.

Automatic run income uses a compact two-column train/income table with a total
row. Map routes use a fully opaque 8-unit colored stroke without a white outline,
with revenue centers/stations above it. This keeps runs distinct from black
track without obscuring tokens or changing path geometry.

When an automatic route preview becomes available, GameTable opens the Map tab
and focuses the union of its route locations. Clicking anywhere in a train's
income row focuses that individual route; the same row toggles back to the full
map. Rows without a run are disabled. Focus uses the existing ScalingWrapper
focusRect animation and the same contextual padding as company station focus.
Location/company/route focus clear one another's toggle identity.

Camera motion remains local presentation: it neither submits an action nor gates
play, and the wrapper owns interruption and teardown. Automatic focus runs once
per new preview, not on tab changes or manual panning; a pending focus is canceled
when the preview disappears. Empty route sets do not move the camera. Returning
to RunningTrains through Undo recalculates and focuses the new preview.

The turn header pairs the current operating company's name with its title-owned
token. The header, its player tint and the game-information strip read the session's
published game state, as PositionPanel does, so for every viewer they change with the
rest of the table once state-change animations complete, and never name a different
turn from the action area. The header does not show the phase; the game-information strip of phase,
train limit and depot is a single button opening a native modal phase chart with a
full-screen backdrop, and hovering anywhere on it highlights the whole strip. The
chart's independent phase and train tables use canonical title data and
highlight the current visible phase, including history positions. Special rust
timing is explicit in the chart notes. Opening/closing is local presentation with
no Action or Undo step. The native dialog owns focus containment, Escape,
backdrop dismissal and focus restoration; it sits in the browser's top layer.

Phase-chart rows include a title-supplied Notes column for phase-specific
purchasing windows, private closures and diesel availability. Compact table
spacing makes room for those notes beside their phase; delayed rusting remains
an explicitly marked train footnote. General rules that do not belong to a
particular phase remain beneath the chart.

The game-information phase uses the same colored badge and contrasting text as
its phase-chart entry, following the title's train-phase palette rather than its
available tile colors.

The turn header uses its own available width to shorten Operating round/Stock
round (or a title round) to OR/SR (or its abbreviation) only when the full heading and turn controls exceed the available width. The table opts out of DefaultTableLayout's top inset;
its history controls and turn header share a 44px border-box height and aligned
bottom borders. The action panel no longer adds a second top border. Other
DefaultTableLayout consumers retain the default 8px top inset.

History train-run entries show train badges and total revenue without listing route stops. In a company's cash ledger, an amount that is a price or revenue rather than a cash change reads "for $N" after the action (“Ran 7 for $250”, “Station at V12 for free”); payouts keep their per-share amount without "for".

History action rows and group headers do not move the history cursor. Rows for actions that changed the map — track lays, train runs, station and token placements, and a title's own placements such as 1832's Port token — open a separate historical map preview. Navigation remains in the history controls.

Round interstitials are prominent, full-width headings in normal document flow. Each sticks at the chronological beginning edge while its round is visible, and never combines into a stack.

System-action history groups omit an actor heading; their events appear directly without a “Game” label or empty header space.

Each OR starts with one “Operating order” entry showing the entire ordered token list, even when unchanged, with 6px between its label and tokens. The set-start bookkeeping action is hidden. This order entry has no bottom divider or movement arrows; later order changes retain their movement diagrams.

Historical map inspection is an explicit, session-owned manual preview, independent of
the history cursor. Only rows for map actions open it: track lays, train runs,
stations (including private and home stations), private markers, and the placements
a title declares through `historyMapPlacement`. The whole row, including its amount
and detail line, is the click target and highlights on hover; other history text
stays read-only. Clicking one shows the map immediately after that action,
including its tiles, stations and reservations, with recorded routes for train runs
and every hex the action placed on outlined.
A separate native dialog owns its map renderer and ScalingWrapper. It occupies
90% of viewport width and height, centered with subtly rounded corners and a
translucent dark backdrop. At widths up to 760px or heights up to 560px it fills
the viewport with square corners.
Its header identifies the kind of action (Historical run, track lay, station, or the
title's name for a placement such as Port token), company, OR and recorded run
revenue. History runs and the expanded company card's Last run share this viewer.
Close, F and Escape dismiss it; zoom/pan controls remain but no expansion control
is shown. The dialog blocks live-map interactions. Opening and closing do not
change the underlying tab, map contents, selection, zoom or pan.

Visible-state transitions invalidate the session-owned preview before the state
swap, including Undo, replay, new actions and history navigation. Camera focus
belongs only to the mounted viewer and uses recorded locations with contextual
padding. This presentation reuses the family map projection across titles; no
train, phase or revenue policy is inferred by the viewer.

Historical map reconstruction applies only map, station, company and round undo
patches after the selected action to a detached projection. It never mutates live
state, moves the history cursor or invokes the autorouter. A three-entry cache is
scoped to the source history state and replaced when that source changes. The
shared projection accommodates title-specific tile sets, station artwork, private
track lays and train route paths without inferring rules from map appearance.

Verification: the finished TOP game's earliest lay/run previews reconstructed
synchronously in about 14 ms and appeared within about 39 ms in a desktop Chromium
check; cached reconstruction took about 1 ms. These are local measurements, not a
device-independent guarantee, and exclude the subsequent camera easing. Browser
checks cover past placements, recorded routes, unchanged table state, read-only
map interaction, fullscreen return, repeat-click closing and Undo invalidation for
both titles. The projection test also verifies action-boundary accuracy and that
neither the source state nor recorded undo patches are mutated.

## Operating-order display preference

The table currently offers no tokens/details control and always renders detailed
chips; the family preference remains in the schema. When offered, the control updates the session's user preference at
18xx family scope. CompanyOrder renders that resolved choice; it owns no saved
preference state. The change is immediate, survives game-instance changes and
reload, and carries between TOP and 1889 for the same account. It leaves the
operating roster, open company card, turn, and canonical state unchanged.

Preferences belong to the signed-in account even when viewing another player,
history, or an exploration. Saves are serialized; failures revert the failed
choice and show a toast. Signing into a different account discards the previous
account's pending presentation and ignores late responses. Undo and action-state
reset do not reset preferences. See `docs/title-preferences.md` for inheritance,
API/cache behavior, and mixed-artifact adoption.

The History tab's menu chooses its View (Auto, Grouped, or List) and its Order (Newest last / Newest first), defaulting to Grouped and Newest last. Both are among the tab's settings (see Tab settings); before any is saved, the `historyOrder` family preference decides the order. Auto shows the grouped history, and the list in a pane under 260px high and at least 520px wide. The order reverses rounds and their grouped entries, retaining chronological events inside auction and operation cards. Round interstitials remain at the chronological beginning of each round. Short histories align to the top for Newest first and bottom for Newest last. Switching order scrolls to the newest end: top for Newest first, bottom for Newest last. Changing the order does not move the game-history cursor or create an Action.

When deferred history becomes complete, the list waits for its rows to render and scrolls to the newest end in the selected order. While the reader is at the newest end (within 8px), history updates keep the list there so new entries stay in view; scrolled anywhere else, updates preserve the reader's scroll position. The scroll belongs to the history panel and does not change the history cursor or preferences. This completion behavior uses the existing Game Context completeness flag and requires new TOP and 1889 UI Artifacts only; it adds no host bridge or Logic change and remains compatible with hosts supplying complete history at session creation.

The historyOrder preference uses existing preference endpoints and defaults for older records; no host bridge contract changes.

History currently omits the “Your last action” marker; no player-relative highlight is displayed.

The history tab reduces the sidebar’s tab-to-content gap from 8px to 4px; other sidebar tabs retain their spacing.

Round interstitials use native sticky positioning bounded by their round section: top for Newest last, bottom for Newest first. At a round boundary the departing heading scrolls away and yields to the next one. While the latest round's heading is in view no older heading sticks over its entries (`headerInView`). There is no stack, duplicate heading, scroll listener, or game-state animation.

A right-aligned Index button above the grouped history opens a native popover over the history list. Its compact phase-colored round buttons follow the selected display order. Selecting one closes the index and scrolls that round’s beginning to the pinned edge without changing the history cursor or game state. Outside click, Escape, or viewport resize dismisses the index; the list scrolls within the available history height.

Round sections contain their content margins, while sticky interstitials have no outer margin. This preserves the 5px card-to-heading spacing and lets consecutive pinned headings meet without a gap at round boundaries.

Stock purchases use one company card with its token and full name, containing vertical source/price buttons. A row submits the selected canonical purchase through the session. Equivalent certificates remain deduplicated, but numbered shares, denominations and presidency distinctions stay explicit. Buyer selection is part of the manual action-menu stage: Buy selects the player; Buy for <owner> selects each available corporate buyer. Back clears that whole stage in one step. The shared UI does not name Union Bank or depend on TOP.

Design review: the ownership/certificate survey includes TOP’s Union Bank, 1841 corporate investment, differing IPO/market/treasury pools and 18MEX certificate denominations. Accordingly buyer and source remain canonical Owner and certificate-pool data, independent of company grouping. This slice renders the existing legal choices for TOP/1889 without adding new corporate trading rules. Verify one card for multiple pools, direct row submission for the selected buyer, distinct numbered certificates and Back without an Action.

Stock purchase source rows label Treasury shares as Treasury. The stock action panel has no separate Back button; the existing staged-selection-aware history controls own stepping back through manual choices.

The miniature token row is centered above the operating pills.

After an acted stock turn, the outer stock handler evaluates the fully composed legal-action set, including title extensions and private exchanges. If only FinishStockTurn remains, it appends that action as a system consequence. Pass remains explicit on an untouched turn, and ownership/certificate-limit sales cannot be bypassed. Undo restores the initiating transaction and automatic completion together. The outer placement preserves optional actions across TOP branch splits, Union Bank purchases, 1889 exchanges, and differing sell/buy sequences; no title’s purchase count is treated as a universal end-of-turn rule.

Stock sales highlight the chosen share-count option in place; there is no separate removable-sale row. When a manually selected company has exactly one legal sale choice and it is one share, the session derives an auto-sourced selection. Confirmation still submits the sale. Undo from the share-count choices clears both the count and selected company, returning directly to company selection for manual and automatic counts alike. Automatic selection is gated by stock menu, company choice, and visible-state lifecycle without an effect.

Company starts select the buyer in the stock action stage, just like share purchases: Start for a player, or Start for the eligible corporate owner. The company list contains only that buyer’s valid starts; buyer-specific prices and canonical start requests remain intact. Global Undo unwinds the existing staged selection.

Selecting a company to start focuses its home locations using the map’s contextual focus bounds. This local selection owns a saved viewport: unwinding the company selection restores the prior tab and viewport, including after changing the selected company, while committing or navigating game history discards the saved view. Map focus remains an imperative ScalingWrapper presentation operation, not a game-state action.

Ordinary station placement automatically selects the cheapest available token with a legal placement, retaining supply order for equal costs. Titles whose token identities introduce a meaningful choice can override requiresStationTokenChoice to retain manual selection. Token selection is derived and marked auto; only the location choice is a manual stage. Undo skips the automatic token selection, and Finish stations remains available until a location is selected. Canonical token identity, costs and placement validation are unchanged.

Station placement masks map hexes without legal placements. Clicking anywhere on a valid single-city hex submits PlaceStation directly; interchangeable slots use the first legal slot. Hexes containing multiple separate cities require a city/slot click, even when only one city is eligible. No location dropdown or confirmation stage is shown; committed placement is undone through action history.

A pending home choice (a title's homeChoice hook, before the company's operating turn, or opened by a lay in a track step, as 1828's Erie once a tile reaches Buffalo/Dunkirk) uses the same placement mask and focus with the offered hexes as the legal set. The action panel only prompts "[company]: choose a highlighted city on the map for its home station." A city or slot click on an offered city submits ChooseHomeStation directly, as does any click on a hex with only one offered city; other clicks do nothing. The home choice takes precedence over track choices, station placement and inspection while pending; a track step it interrupts shows no track choices until the choice is made. There is no confirmation stage; a committed choice is undone through action history.

Company auctions (a title's `stockRules.companyAuction`, such as 1817) replace Start with an Auction stock menu. It lists the auctionable companies as tokens; choosing one is a manual stage that offers home cities with the same placement mask and focus as a pending home choice. A click on an offered city, or anywhere on a hex with one offered city, records the home as a second manual stage; the home choice takes precedence over private stations, station placement and inspection, but follows a pending homeChoice. The opening-bid control then appears. Its amount is derived as the lowest bid the player can make and form a company with, and becomes a manual selection only when the player changes it; there is no auto-sourced stage. Choosing the selected company again clears the company, home and bid; there is no Back. Undo unwinds the bid, the home and the company in that order before game history. Changing stock menu clears all three. Bid submits AuctionCompany directly.

Companies whose president chooses their home as they start them (a title's `companyRules.startHomes`, such as 1833NE's Variable Start railroads) add a home stage to Start between the company and its price. Choosing such a company offers its home cities, at every price it may start at, with the same placement mask and focus as a pending home choice; the action panel prompts "Choose a highlighted city on the map for [company]'s home." A click on an offered city, or anywhere on a hex with one offered city, records the home as a manual stage, and the price buttons then appear, each priced with that home; the panel names the home and what it costs the company's treasury. A price click submits StartCompany with the home. Undo unwinds the home, then the company. Choosing the company again clears its home and price. The map offers one set of cities at a time, in this precedence: a pending homeChoice, a company auction's home, a starting company's home, a private's station; `MapModule.offeredCityLocationIds` is that set, which both the click handling and the placement mask read.

While a company auction stands, the stock action panel shows only the auction: the company, its home, opener, high bidder, high bid with its starting price, and the current bidder's limit. The bid amount is derived in the same way and becomes manual when changed; Bid and Pass submit directly. The winner then sees the formation panel: one button per allowed size and one per private that could be contributed toward the price. While privates can be contributed, a line under them shows the winner how the price splits between cash and the privates chosen so far, updating with each choice. A size is pre-chosen only when the phase allows exactly one; otherwise none is pressed and Form stays disabled with "Choose a size", or with the payment problem while the chosen privates cannot pay the price. The formation is applied without the panel when there is one size and nothing to contribute. Size and contribution choices are manual and unwind before game history.

A selection-auction opening shows the remaining lots with income when any of the title's lots earns some, value, an opening bid column only while some remaining lot opens at other than its value (1861 and 1867's minimum bids, 1817's seed money, a discount on the next lot after every player passes) and, below each name, the start of its power (the private's card shows it in full). A title that deals its lots into tiers (1817's Volatility pyramid) shows them as a pyramid of discs, first tier on top, each labelled with the lot's initials: the tier that may be nominated from sits on a band with its lots filled, a sold lot takes its buyer's colour, a removed lot is a dashed ring, and a slot emptied before the title kept its lot is an empty dashed ring. Every disc is a button that shows its lot in a detail strip beside the pyramid (below it in a narrow pane): name, value, full power with place links, and where it stands (its row and whether it is open, the buyer and price, or that it was removed). Hovering with a mouse previews a lot in the strip; tapping keeps it there. For a lot that can be sold now (an open lot while nothing is bid on, or the lot being bid on) the strip adds what its sale does: which lots leave the game, from the title's `lotsRemovedBy`, and which row opens or that the auction ends, from the title's tiers (`LotTiers.openTier`); the lots that would leave are striped on the pyramid. Inspecting a lot that cannot be sold keeps the stripes of the staged or auctioned lot, which carries an amber ring. Inspection is view state, not a staged selection, so Undo never pops it. On the nominator's turn, tapping an open lot also stages it; tapping the staged lot brings it back into the strip if another lot is shown, and clears it if it is already shown. Auction stages a nomination with the bid control at the lot's opening bid; Bid submits NominateLot. Under a pyramid the turn line names the staged lot and the player's cash above an inline bid control. Choosing the staged lot again, or Undo, clears it; there is no Back. Pass appears only while the title lets a player pass instead of nominating. An award's history entry names the lots it removed. While a lot is being auctioned the bidding card shows the nominator, high bidder and high bid (under a pyramid, beside the lot's detail strip and a Pyramid button that opens the pyramid in a modal dialog, read-only, closed by its close button, Escape or the backdrop); Bid submits BidForLot at the staged or minimum amount and Pass submits PassSelectionAuction.

Station tokens without artwork draw their label in the colour that contrasts with the token's fill, and labels of four or more characters use a smaller size to stay inside the token.

Reaching the title’s ordinary station-placement limit produces a canonical system FinishStations action in the placement cascade. The UI advances without an extra click. Titles permitting additional placements retain the placement step. Undo reverses the placement and its automatic completion together.

A trainless company entering RunningTrains receives a canonical empty RunTrains system action. With zero revenue and no trains, withholding is automatic when permitted by the title. The distribution still applies market movement and operation effects, then advances to BuyingTrains without either player prompt. Existing recorded runs with revenue retain their dividend decision even if their trains rusted afterward.

When a selected track hex has exactly one legal tile definition, its tile and initial legal rotation are auto-selected. The picker scales that tile directly into the hex with no arc detour; rotation and acceptance remain available. The map preview is suppressed during this local entrance using the existing in-flight flag. Undo skips these automatic stages, and reduced-motion displays the selection immediately.

After a track lay, construction automatically finishes if the composed action handlers offer no further ordinary, private, or consent-based track placement, nor, while the company has a lay left, a loan that could pay for one. The system completion is part of the lay’s action cascade. A company entering construction whose only legal action, for every active player, is finishing it finishes the same way, in the cascade that starts its turn. The map prompt reads “Choose a space or” with a Skip button; skipped/finished construction advances through the canonical FinishTrack action.

The currently operating company always displays its detailed chip. Station placement presents “Choose a city to place a station or” followed by Skip.

A title's location power with a `stationStepLabel` (1832's Port and Cotton tokens) appears beneath that line as a button with the label, such as “Place Port token”, while the power is available, in place of “No legal station placement is available.” The button starts the power as its private's Use button does: the map offers the power's locations under its prompt, and a click places the token. A title's own station-step placements (`titleStationActions`, such as 1832's “Place Key West token in Miami”) appear as buttons in the same row and commit when pressed. “No legal station placement is available.” is centred.

Entering station placement with no legal token/location choice automatically finishes the step. This uses full placement validation, including available tokens, costs, connectivity, reservations and the title’s placement limit.

Earnings choices are direct-submit cards. Each shows per-share dividends, retained income, recipient payments and market-price movement before selection. The movement draws one arrow for each step the payout moves the price: → for a rise, a red ↓ for a fall, and “stays at” with the price when it does not move. Clicking Pay, Half-pay or Withhold commits the existing validated action immediately; there is no confirmation or manual selection to unwind afterward.

Leaving RunningTrains, including Undo, restores the viewport saved before its
first automatic route focus. The saved view belongs to that company's running
step, rather than the asynchronous route result. Manual map pan or zoom discards
it; route-row focus remains part of the temporary inspection. Restoration uses
ScalingWrapper's interruptible 180ms camera motion and neither gates game actions
nor changes canonical state. Leaving before a result arrives cancels the pending
focus without moving the map.

Train purchase choices commit immediately through the session's `buyTrain`
method. There is no local confirmation selection for depot, Market, or exchange
choices; global Undo reverses the committed purchase. A compact train-badge row
shows this company's purchases recorded in the current train-purchase step.
All available depot types and legal Market offers precede the next depot type,
which is disabled and labeled Upcoming. Market offers group matching type and
price while retaining the selected physical train's identity for the action.

Train buying separates Depot, My companies, and Other companies. Company sources
include only offers accepted by the canonical transfer validator at their minimum
price. Source and train selection use stagedSelection; editing the negotiated
price updates that train selection, so Undo first returns to the train choices,
then the default depot, then committed history. Commit uses OfferPurchase:
shared control settles immediately, while a different controlling player accepts
or declines the offer. Union Bank presidencies use their controlling player for
this distinction. Purchased badges include accepted intercompany transfers and
name the selling company after the badge; depot and Market purchases show only
the badge.

BuyingTrains automatically completes with a System FinishOperatingTurn when the
composed title handler offers no decision other than ending the turn. Legal
company transfers, depot/Market purchases, exchanges, compulsory funding, private
powers, and pending responses keep their opportunity to act. This is canonical
state flow, not a client click; Undo reverses the automatic completion together
with its triggering purchase. Titles retain their own purchase limits and train
requirements.

A construction outline belongs to the current track selection rather than a
persistent map inspection. Choosing a construction space clears the previous
inspection; finishing or canceling that selection removes its outline. The
normal beforeNewState reset clears it after a committed lay and its automatic
follow-up actions, without affecting historical-map selection.

Phase-dependent tile revenues display contiguous phase-colored value cells, arranged horizontally or vertically according to available tile space. Titles can supply stage colors for names that differ from tile colors. Fixed revenues retain their circular markers.

Map bounds pad the map shape by 26 map units on every side in every interaction mode, so masking unavailable spaces never resizes the map. Only the unavailable spaces themselves are dimmed; nothing outside the map shape is drawn for masking.

Action-selection button text uses regular weight, including nested labels and stock action choices.

Placement masking focuses the map on the union of its legal locations, with the existing contextual focus margin. The table uses the same location set for masking and camera framing. Focus refreshes after visible-state updates and legal-target changes, not tile selection or rotation. Empty sets do not move the camera. This is local camera assistance through ScalingWrapper, not a game-action animation; it does not gate interaction or mutate game state.

Staged revenue layout favors horizontally centered rows or vertically centered columns. Track/stop clearance and staying inside the hex take precedence over centering.

Station-placement selection outlines belong to the placement selection, matching track placement. They disappear when the visible-state update begins and do not return after placement, cancellation, or Undo clears the selection. General map inspection selections also clear before publishing a new visible state; historical-map previews retain their separate explicit selection ownership.

Stock-menu navigation (Buy, Sell, Start and title-specific staged choices) uses light buttons. Dark action-button treatment is reserved for submission. The root stock prompt includes an inline lowercase pass, or end turn after acting, only when FinishStockTurn is legal.

Station Skip rejects only a pending placement, not a token selection. Automatic cheapest-token selection (or choosing a special token without placing it) does not commit the company to a station purchase; Skip submits FinishStations and Undo restores that decision.

Automatic history consequences stay with their triggering event. Meaningful
sold-out market moves are shown in the stock round that ended, without player
attribution; no-op moves remain hidden. Flotation shows its recorded certificate
exchanges and patch-derived presidency/closure changes. Phase entries show forced
private exchanges and income changes alongside closures and resulting presidencies.
Company history is reconstructed from recorded patches, never from current owners
alone, and does not mutate state or initiate gameplay.

Track-consent responses use the same compact summary and direct response controls
as negotiated train purchases: requesting company token/name, location and small
proposed tile, then Allow/Decline. No separate inspector card or deciding-player
caption is shown. Title policy still determines whether consent is needed; the
shared response layout initiates decisions only through session callbacks.

While track consent is pending, the construction controls are suspended: show the
permission response without the space-selection prompt or Skip button.

Track permission history distinguishes requests, declines, and approval that actually lays track (including its cost). A declined response appears above the resumed construction prompt until the next user action. The notice derives from visible recorded actions, so undo and history navigation do not retain stale notices.

Pending track permission projects the requested tile and relocated stations from canonical request details into the table map at 55% opacity. The map is read-only during approval and focuses the requested space with the existing contextual placement focus. Resolution/undo removes this projection; historical map inspection takes precedence.

Map availability never uses dashed target outlines. Masking shows legal placement areas; solid highlights identify only the selected, focused, previewed, or hovered target.

Selected track placement shows its cost in a dark floating chip below the map tile, scaled with the picker and fading with its controls. The table action prompt does not repeat the cost.

Forced depot purchases use the ordinary train button and show the required cash
contributions before purchase. Clicking the train executes canonical mandatory funding steps and buys it. Share-sale choices are presented separately, and completing the required sales waits for that explicit train click. Negotiated train sources
remain selectable before that commitment when company cash permits them. Reload
and undo do not themselves execute funding actions.

When more than one train can be funded (1846's 5 and 4/6), the forced train view first names the company with "must buy a train" and lists each fundable train as a train button with its own plan beneath: the treasury shares it would issue, each owner's contribution, the shares still to sell or the shortfall. Choosing a train starts its funding and, when no sale is needed, buys it. With one fundable train, or once funding has started, the forced train view names the obligated company beside its token and shows the required train badge and price. Each legal funding sale appears as a company token above its share count and proceeds. Clicking commits the sale directly; Undo reverses the committed sale. A sales ledger persists throughout funding. Raising sufficient cash reveals the normal train purchase button; it does not purchase automatically. Completed contributions remain visible above the next owner’s shortfall, derived from the current funding sequence’s visible actions. Pending cash contributions are shown and executed on that explicit purchase click.

On entering train running, a company with no trains or no connected station route
records an automatic empty run. Empty, zero-income runs automatically withhold
when supported by the title. History retains these actions and their market
consequences, while the action panel advances without a run or payout click.

A company whose run the title's rules compel (`RouteRules.runCompelled`) also runs
without a click, as part of the Action that leads to its turn. The run panel, with
the best routes and Run trains, appears for it only when that Action brought no
legal run, as when the routes could not be proved best in time.

A compact game-information block sits between history controls and the sidebar
tabs. It shows title-supplied company roles with tokens in a single compact row (full names on hover), plus the
visible state's phase train limit, so historical navigation shows matching data.
In a phase where minors and majors have their own limits, both show with the
majors' first, as "4/2", in the block, the board's depot area and the phase
chart, whose phase notes open by saying which is whose ("Train limit: majors 4,
minors 2."). A phase with only one kind of company shows that kind's limit.

Titles may supply additional compact game information below that row. TOP shows
its three non-initial tranches as grouped station-token slots, populated from the
visible state's tranche assignments; unfilled slots remain visible.
TOP's unavailable unfilled tranche slots show empty dashed circles with lock icons;
currently available slots show empty solid circles with a light muted fill. Availability follows the
title's tranche rule, including the preceding companies' operation/sold-out condition.

Keyboard shortcuts M/K/S/T select Map/Market/Spreadsheet/Tiles. P/H/C activate
the existing Players/History/Chat tab controls, preserving their normal behavior.
Modified shortcuts, repeated keys, and typing within inputs, editors, or dialogs
are ignored.

Private purchases open from Buy privates into a staged source choice. When only
other players' privates are eligible, the Buy privates entry is muted (text only, in
the later-step colour) but stays enabled; it turns solid while open. They always
open on Mine, because buying from another player is rare; the Mine / Other players’
toggle appears whenever another player has an eligible private. With none of the
player's own privates eligible, Mine stays selected over a dashed empty box (title
text through `privatePurchaseEmpty`, default "You have no privates to sell"). Cards show private income and the legal purchase range. Selecting one opens price
entry and Buy (same controller) or Offer (seller approval). Sidebar/header Undo
clears the asset selection first, then the source stage; canonical purchases retain
ordinary undo. During the picker, unrelated operating prompts and private powers
are hidden. Source selection resets before publishing the next game state.

A horizontal operating-step strip sits below the turn header. The current canonical
step is highlighted, prior steps muted, and later mandatory steps noninteractive.
Station/Run destinations may finish optional track/station steps through session
methods and canonical actions. Pending selections or decisions block these shortcuts.
The session waits for each visible transition and stops if a required decision or
company/round boundary intervenes. Prior-step buttons never navigate or undo.
Steps completed without an action show an inline second line: Not available for
canonical automatic completion, Skipped for voluntary completion. These labels
use current-operation actions and step results, and have no explanatory tooltip.
The step strip also summarizes performed actions inline: N laid, Placed, Ran for
$N, Paid out/Withheld/Half-paid, and N bought. Counts and outcomes come from the
visible canonical step state, including partial progress in the current step.

### Stock action strip

The stock round uses a persistent rectangular action strip directly beneath the
header. Only legal action categories appear; title UI supplies additional choices
(such as Split) and their selected state. Selection replaces the current manual
stock selection using the session; switching away from Split clears its selection too.
Buy and Start show the eligible purchasing owners within their choices, only when
there are multiple owners. The purchasing-owner selector shares the stock action
strip’s sliding pill highlight, retains corporate cash labels, and follows the
session’s selected buyer. This local selection feedback does not gate interaction;
reduced motion disables sliding and entry/exit fades. Pass / End turn is separated at the right and commits
immediately. The action pills center across the full strip when they fit clear of
Pass / End turn; otherwise they center in the remaining space to its left. The
layout measures the current choices and turn button. As space narrows further,
stock pill padding shrinks to 4px, reserving an 8px gap between the pill group
and the turn-button area. When the choices cannot fit beside Pass / End turn even
then, they take a centred row of their own with the turn button on a row beneath
them at the right; a strip with no turn button (spectators) stays one row. A pill
group wider than its row overflows to the right only, so the first choice is never
cut off. Padding returns, and the rows rejoin, as space grows. This supports title-specific categories
and either turn-button label use the same rule. The strip remains outside the
scrolling action choices. It sticks to the top of its scroll container above
the action content whenever that area scrolls vertically.

Titles with private sales between players add a Privates category while the active
player may offer for another player's private. Its panel lists those privates with
their owners, a price field starting at the private's value within the title's price
bounds, and an Offer button that
submits OfferPrivatePurchase directly. While the offer awaits its answer, ordinary
stock choices and the strip's pills are withheld and the action panel shows the
shared purchase response, "[buyer] offers [price] for [private]" with Accept and
Decline for the owner. The answer returns the panel to the buyer's turn.

After a turn's purchase, Buy remains available only while the title allows a
further share (such as several brown-zone shares of one company); it then lists
only those shares.

The Buy panel centers its contents vertically in available pane space and keeps
share choices horizontally centered. When content exceeds the pane height, the
action body scrolls with the beginning of the content still reachable. In the
non-paned layout, Buy expands the action area to its content height like every
other action state (see Sidebar layout). Buy cards form a single
horizontally scrollable row in the non-paned layout, centered when they fit and
starting at the first card when they overflow. In panes, cards wrap into rows. Corporate share offers show a cream
YOU PAY amount beneath the share box when the purchase preview requires cash from
the viewing player. Amounts come from preview payments; fully corporate-funded
and personal purchases omit the label. Offers with multiple prices preserve the
corresponding distinct contribution amounts.

The share purchase view reuses CompanyDetails in a vertical layout: identity and
trains, financial summary, ownership with clickable legal purchase source rows, then private
companies and powers. Source rows commit the selected owner's purchase directly.
The operating-order detail retains its horizontal layout. Title-owned power
descriptions and pool labels are shared between both presentations.

During a stock round, company ownership rows use canonical stock-round sales to
mark sellers red. Sellers remain listed at zero shares, displayed as a dash. The
marker is scoped to the current stock round and follows visible state on undo
and history inspection; no sales are inferred from changes in share counts.

Stock choices appear only after selecting Buy or Sell. Compact company pills
show the token beside the price above compact source rows. Buy lists only legal sources for the selected buyer,
side by side beneath the shaded token/price header, with a tiny source label
above its larger share count. A single source fills the width; multiple sources
have short vertical dividers, the market always first and the rest in certificate order. Differing purchase prices remain explicit. Clicking a source commits the purchase. Sell lists only companies with legal sales, using the same token/market-value
header as Buy. Company headers remain visible with the selected company highlighted. Its legal
quantities appear in a separate row below with proceeds. Selecting a quantity
stages the sale; switching company clears the previous quantity;
the existing Sell submission and Undo behavior remain. No full company cards occupy the action
panel. TOP abbreviates PEIR and places it last; other choices retain market order.
Switching the buyer recomputes legal options from the session.

Sidebar game information pairs train limit with depot availability. Each currently
available depot type uses the title's train badge and canonical remaining count
(infinity for unlimited supply); sold-out types are omitted. Clicking anywhere on
the strip, Depot included, opens the full phase chart, whose train roster shows live
remaining counts. All available types are highlighted; exhausted rows are muted.
After the depot come the loan figures of a title with loans and any facts the title supplies
(1817's seed money during the opening, and when the game ends once that is set), in the same
label and value style; the strip wraps on narrow screens.
Title-specific company roles share the compact information row; TOP labels them
Main and Short. Additional title information such as tranches follows below.

The optional Bank tab is one card, also shown in the Entities tab as a column after the players': the bank's cash where it has a limit (Broken once it breaks),
its remaining loans and interest, then what it sells, each with its price: bank pool shares
(never an initial offering), privates and other lots, rights and tokens such as ferry and coal
markers with how many remain, and trains, then the companies any player may start now. Auctioned lots show the high bid with its bidder's dot,
or the minimum bid; a lot's name opens its description. A row the viewer may buy from now has its
price as a green button, and pressing the row or the price opens a popover beside it. Shares
open the company card's Buy choices limited to the bank pool. Lots, rights and trains offer a chip
per purchase with its exact price, which can differ from the row's (1894's London Shipping
discount), and a note such as the loans a train would take. One press on a chip commits the
purchase; Escape, clicking outside, or pressing the row again closes the popover without an
Action. Trains and rights are bought by the operating company, named in the heading. Bids,
trade-ins, emergency purchases and buying from other companies stay in the action panel.

Expanded operating-order company cards show Cash, Par (if present), Market, and
Last run below the header. Last run uses the latest visible RunTrains revenue;
clicking it invokes the same historical map preview and route focus as history.
A company without a recorded run shows a noninteractive dash.

Stock-round company choices follow stock-market operating order, including market stack tie order. TOP places PEIR last, matching its special operating position.

Unfloated buy choices show a dark band between their header and sources: “N to float”. The remaining share count comes from title CompanyRules and shares the flotation eligibility calculation; floated companies omit the band.

Starting a company keeps all legal company tokens visible, highlighting the staged selection. Legal par choices appear in a second row with large par values and the full purchase cost underneath, using the matching market space background colors. Switching companies replaces the staged selection; selecting par still submits immediately.

Sell headers show the player's current holding count and sale price. In titles
that allow extending a sale block, the price remains the block's original price
for the current turn. Subsequent legal quantities are additions, with rules
evaluating the cumulative limit. History renders one total-sale sentence for
that block and retains the individual consequence lines and order diagrams.
Undo recomputes the total from the remaining visible action prefix.

When private purchases are legal during an operating turn, Buy privates sits at the right end of the OR strip after Trains. It opens the existing staged private-purchase panel and highlights while selected; there is no duplicate entry button in the action panel. The purchase remains optional and available across eligible OR steps, rather than becoming a sequential step.

Private purchase choices reuse compact private-card headers with name, income and purchase range, without descriptions. A company bought by a company, private or minor alike, opens its price at the top of the title's range, capped by the buyer's treasury. TOP omits the chooser heading because Hunslet is its sole buyable private. Other titles show AVAILABLE PRIVATES. When both sources exist, Mine / Other players uses a short vertical divider and a selected background.

Private purchase cards use equal-width responsive grid columns. Another player's ownership is shown beneath the card as right-aligned “owned by [name]”.

Private train powers use the same colored train-and-price buttons as ordinary train buying. The prompt identifies the private that closes. Clicking a legal train commits its private train purchase directly through the session, without a dropdown or confirmation step.

Private tile powers reuse the ordinary map mask, focus, staged tile picker, rotation, cost chip, cancel and accept controls. A sole power is auto-selected; multiple powers require a manual choice. The selected private's construction terms supply legal locations, definitions, payer and connectivity, and acceptance submits LayPrivateTile rather than an ordinary track action. Private construction takes precedence over normal route/station interaction while active. Cancel clears the tile preview; Undo clears manual tile/power selection before reverting a committed action and skips auto-selected power stages. 1889's Mitsubishi Ferry prompt is “Place the port tile”; Ehime Railway uses “Place a tile in Ohzu”, both in sentence case. Committing or undoing retains the existing session reset and map animation lifecycle.

The OR strip exposes optional Buy privates (Buy Hunslet in TOP) and Use privates buttons only when their actions are available. At panel widths from 481px to 720px, two available buttons collapse into a Privates popover with the same choices; a sole available action stays direct. At 480px or less the steps take the full width and the available buttons move, uncollapsed, to a row of their own centred beneath them; the row is absent when no private action is available, and an open popover closes when its button is hidden. At 420px or less step labels tighten their letter-spacing so every label fits at 320px. Verification is manual, crossing 480px with the popover open. The popover closes on selection, outside click, or Escape. Use privates is a manual session selection sharing the purchase chooser's lifetime and Undo handling. It reveals the existing private-power controls and suppresses the ordinary OR action prompt until dismissed; required private-power windows remain visible independently.

### Operating income projection

Operating income scans recorded actions once in forward order. Shared StartOperatingRound and FinishOperatingTurn actions record net-worth snapshots using title valuation rules; DistributeEarnings records its round identity, company name and payments. Completed rounds use their closing snapshot; unfinished rounds use the latest round-start or company-completion snapshot. No engine, replay patches, or historical states are used by the calculator. Player-income and net-worth footnotes appear only in Player view. Old unpublished local examples are migrated once in the development host.

Company-change and cash history ledgers own both their initial data and copies of inserted undo-patch values. Recorded action payloads remain immutable during backward reconstruction, and retained presidency changes are value snapshots independent of later ledger changes.

History descriptions and company-name lookups use the same visible history context as grouping and ledger reconstruction. They must not read the animation-delayed table state: a jump can publish ending actions before the displayed starting state has settled.

### Read-only position panel

History, spectators, and non-active players see PositionPanel, beneath the title's `offTurnPanel` snippet if it supplies one, in place of the action snippets and stock menu, except while a private auction (offer, waterfall or selection) is open: live spectators and non-active players then see the same turn heading above the title's action snippet: the auction's lots, prices, bids and bidding card, or the par a won private awaits, with no action column, bid control, Offer, Pass or staged selection. Those controls and selections belong to the player whose turn it is, judged from the valid action types so they do not drop out while an action is submitting; history still shows PositionPanel. `offTurnPanel` renders wherever PositionPanel does, in history and after the game too, so the title decides what belongs there: 1828 announces a failed merger in it and opens the M&H exchange for an owner off turn, whose offers are empty unless the player may act. OR chevrons remain visible as disabled progress indicators, with private-action buttons omitted. Live spectators and non-active players also keep the stock action strip during a stock round: it lists the title's stock menus (Buy, Sell, and Start while unstarted companies remain) as disabled pills with no selection, no Pass/End turn, and no title-specific extras; history hides the strip. In those live positions the panel opens with a large turn heading naming the player on turn, with that player's color, followed by "'s turn": the player who must set a pending par, otherwise the turn manager's current player. Additional active players from private timing windows are not listed; the heading always identifies the player whose stock or operating turn it is, and is omitted while no turn is open or no player may act, such as in a stalled auction. Status headings omit player names; event details retain actor names where relevant. Historical chevrons identify the selected event’s step; live spectators see the current decision step. The panel presents event-specific information, including purchased train badges, prices, payouts and recorded route revenue, without a generic cash/inventory row. Run tables reuse TrainRunTable, including the income headings, train badges and total; recorded payouts reuse EarningsCard as a noninteractive result with recipients and market movement. Run tables appear for the run event, not subsequent payouts; the round and operating-company labels remain in the shared header. It does not mount action choosers or the automatic route calculator. The one interactive exception is the standing-instruction bar, which live seated players keep beneath the panel during an open stock round (see Standing instructions); history hides it. Track results render the recorded tile and rotation; upgrades show the previous tile → replacement, with “for $N” for a positive cost and no coordinate label. Results reuse GameEnding with the supplied position state. Once the displayed state has a result, every viewer, including hotseat play and an acting admin, sees PositionPanel with no private-auction exception, and no module stays interactive. A called or conceded game shows the shared called-game outcome under a “Game over” eyebrow instead of final wealth, and its history ends with a standalone event row describing the call, credited to no player or company.

Every game-data lookup in PositionPanel comes from the session's published game state and the actions up to its action count, so the panel follows the animation framework like the rest of the table and updates once state-change animations complete, in live and history positions alike. Title-provided names, train definitions, token appearances and auction rules remain presentation inputs. Auction lot lookup takes that same state explicitly. Returning to an actionable current position restores the normal controls. The mechanism is shared across title-specific auction, stock and operating procedures; state labels belong to the existing finance-example flow, not a universal 18xx turn sequence. No bridge or host API shape changes are introduced.

18xx history stepping skips finish-track, finish-station, finish-operating-turn and non-pass finish-stock-turn bookkeeping records without stopping on them, except just before one of the viewer's own moves (see Standing instructions). Automatic stock-turn completion after a purchase creates a stop only there; the purchase and next player's pass remain separate stops. PositionPanel keeps the preceding action description after an exact jump to bookkeeping. A share purchase that floats a company is one step, and PositionPanel shows the purchase and flotation together, including the recorded capital detail. Train runs and payouts remain separate stops. Exact history targeting and stored records are unchanged. Read-only operating progress and the round/company header use the same visible history context as the position panel, except where the header names the turn to come (see the phase header).

History navigation projects map framing from the selected history context: a recorded run fits all route locations, a committed tile lay fits its location and outlines that hex only while its event is selected, a station placement fits and outlines its tile with a “Placed [token] for $N” summary, other OR events fit the operating company’s stations (reserved homes if none are placed), and stock/auction positions fit the full map. Route overlays are limited to the selected run event. Camera framing is applied without an additional animation after the displayed map reaches that history position; cancelled navigation cannot apply stale focus. Live placement and autoroute camera effects do not run in history. Historical inspection modals remain independent.

For pass-order stock rounds (TOP), player-card headers show a compact turn-position number instead of Priority deal. A fresh SR clears the numbers; each passed player receives “Next N” from the existing pass-order projection. Outside the SR all player cards show their established positions. Consecutive-pass titles retain the priority-deal marker because their pass order does not establish fixed next-turn positions.

Player cards always follow turnManager.turnOrder. During an SR the prospective order affects only the “Next N” labels (or priority marker for consecutive-pass titles); cards reorder only when the round commits its next turn order.

Player-card reordering uses Svelte animate:flip on the existing keyed articles (180ms); the Companies, Entities and Privates cards do so in 200ms. This is non-blocking layout settling: it has no action sequencing or interaction dependency, can be interrupted, and does not own card state. History navigation also animates reordering; reduced-motion preferences and a silent restore, which publishes without calling any state-change listener, suppress the motion. The session's `restoredSilently` reads that from the intent of the transition it publishes, so a view switch published while a listener step is still running counts as silent; the operating-order pills follow the same flag.

Operating-order chips use the same 180ms Svelte animate:flip layout settling on keyed list items, with no game-state or interaction dependency. Reordering animates during history navigation too; reduced-motion preferences and a silent restore suppress it.

TOP branch allocation opens automatically with an auto-sourced empty allocation after par selection. Two outlined Parent/Branch panels contain stations, trains, Hunslet when initially present, and cash. Transfers remain staged until Confirm split; arrows move assets between panels, protected homes cannot transfer, and the first transferred station supplies the internal branch-home token assignment without a separate choice. Undo resets manually edited allocation to its initial automatic value before backing out the par selection. Station names use the table’s normal location-focus callback. The branch panel includes its bank grant in cash and cannot transfer that grant back to the parent.

Branch allocation uses one cash slider spanning both panels and one parent-cash input; branch cash is a read-only total including its bank grant. Empty train/Hunslet sections remain on the parent only if it originally owned those assets, and are hidden on the branch. Transfer arrows use larger borderless shaded buttons.

### Place names and links

Player text names a map location by its printed name, or by its coordinate when the hex has none; `RailwayMap.placeName` owns that choice. Text that may link a place carries a place reference (`placeReference` in `@tabletop/18xx`) instead of a name: private descriptions, the shared history description when PositionPanel asks for references, the awaited-decision text, and the deciding player's track-permission prompt. History rows, toasts, tooltips and the route breakdown pass names instead and show no links, since a history row is already one button that opens the historical map.

PositionPanel (headline, detail lines and consequences, and the awaited decision), the track-permission prompt, private cards, the 1817 lot table, and the title prototype's private list draw each reference as a dotted-underlined name (`PlaceLink`), reading the name and reveal action from the place-links context. GameTable provides that context: activating a link closes a historical map preview, switches a tabbed table to its map, outlines the hex on the map's outline layer (`outlinedLocationIds`), and brings it into view in each map viewer. A viewer that auto-zooms (the map view, and the board while **Auto zoom** is on) focuses the hex with about four hexes of the map around it, so the player can see where on the board it lies; any other viewer pans at its current scale by the least amount that brings the hex into view with a small margin (`ScalingWrapper.revealRect`). The outline is GameTable's own revealed location, separate from inspection, construction and station selections and from history's selected-event outline, so it shows in live and history positions alike. Activating the link of the revealed hex again focuses it again; the next published game state, including a history step, also clears the outline. Lot cards in 1822's bid boxes link each minor's home and each concession's home and destination. The title prototype table provides its own context that inspects the hex in its finance map. A place link inside a private-description row does not toggle the row's popover, and the 1817 pyramid's discs show initials only, its detail strip carrying the links. 1862's Parliament panel links the home of the company petitioned for or auctioned.

### Sidebar tab typography

The shared table owns Players/History/Chat label typography in component CSS so
published UI Artifacts carry the 11px uppercase labels and their letter spacing.
It must not depend on the Site Frontend scanning the family source for Tailwind
utilities. Title harnesses scan family sources for other utility-class styling.

### Construction reach and placement eligibility

During tile laying the mask exposes every location reachable under the laying
company's construction rules, plus legal placement locations granted by special
powers. Available tile inventory, cash, phase and remaining lays restrict clicks,
not the displayed reach. Blocked cities still stop network traversal. The camera
fits the exposed area. `MapScene.highlightedLocationIds` owns mask visibility;
`legalLocationIds` independently owns selection and hover eligibility. Station
placement continues to use its legal placement locations for both sets.

### Explicit history jumps

Round interstitials navigate from their entire surface to the final recorded
action in that round, including bookkeeping omitted from displayed entries.
Company headers similarly navigate to the final action in their operation group.
Both use exact action boundaries so the selected section remains complete and
the next section is not shown. Jumps request exact state-only navigation and are
disabled while the session/history is busy. These controls do not open the
historical map preview modal.

### Compact player portfolios

The Players and Entities tab menus choose the player cards' format: Full, Compact, or
Columns. It changes all cards together and is one of the tab's settings (see Tab settings);
before any is saved, the `compactPlayerCards` family preference decides between Full and
Compact. Columns sets each player's figures beside their shares, always keeping the shares
column, centers "No shares", and lists a bid reserve on its own row. Company-map
links and private-description controls retain their own behavior. Compact cards
hide the Ownership label and the entire Privates/Income/Value header, and arrange abbreviated company holdings
in two columns, preserving percentages and presidency markers. Company tokens remain visible. Numbered railway
shares appear inline centered between the company abbreviation and ownership percentage (for example PEIR 3, 5, 6),
with location names retained as accessible labels/tooltips and map-focus buttons.
Reordering cards and navigating history preserve the preference; it is presentation only and never a game action.

Company links in player portfolios focus all track reachable from the company's
placed stations, respecting blocked cities and impassable borders, with reserved
homes as the fallback for companies without placed stations. Clicking the same
company again fits the whole map. History station-focused navigation retains its
separate station-only behavior.

The operating-order strip is visible only during operating rounds, including historical operating positions, and is hidden after game end. Active player cards use a reinforced outline with the normal unshaded header; the live round header pairs each active player name with their player-color dot and the same typography as the operating company.

After a stock share sale settles, keep the Sell menu open at company selection if the same player remains active in that stock round and has another legal sale. Clear the previous company and quantity selection; normal reset behavior applies when the turn or round ends.

Offered-lot auctions distinguish the auctioneer and initial value from a bidder and high bid. When an offered-lot bidder cannot make the minimum legal bid, the handler records a system PassAuction; it preserves the procedure's re-entry and forced-purchase rules. TOP opts into a system OfferAuctionLot when its auctioneer has exactly one lot remaining; the offer appears in history and bidding opens without a manual selection. Stock rounds likewise record a system FinishStockTurn when the title's full action handler exposes only finishing/passing. These decisions belong to game logic, not a client effect; optional exchanges, starts, and title-specific actions prevent automatic passing. Waterfall auction offering/purchase behavior is unchanged.

Tile selection, placement previews, legal tile hover, and history tile focus use a solid orange (#f07818), eight-unit outline with rounded joins.

The board's depot area lists Phase, Train limit and, for a title with a limited bank, Bank: its remaining cash, or "Broken" in the negative colour once the bank has broken. History marks the action that broke the bank with a "The bank is broken" note on a red-tinted panel with a 4px red left edge, like a phase change's, naming the last operating round when its set is under way, or the next set of operating rounds otherwise.

The operating-order chips are centered when they fit and scroll from the start when they overflow, inset by enough padding to show the operating chip's shadow and token ring.

Live and historical table maps allow manual zoom to twice native size. ScalingWrapper keeps its original maximum for callers that do not opt in; no host-bridge contract changes are required. TOP and 1889 UI artifacts need republication to adopt the increased map zoom.

X and T upgrade locations show only the standard tile-label-sized X or T, inset from the left edge and vertically centered. This marker remains on yellow tile placements until the tile itself carries the label; tile definitions remain unchanged, and existing tile labels are not duplicated.

Routes render above tile artwork and map borders as continuous round-ended strokes with a darker shade of each route’s color as their border. A route into an offboard ends in the same point as the printed track's offboard spike, filled in the route's color with the same darker border, rather than running on to the offboard's centre. City interiors are masked to preserve station tokens; cities have no route outline. Matching regular track endpoints are redrawn only within a two-unit strip across tile edges above the map borders, without bridging unmatched track ends. Map names render above these seam repairs. Names up to 18 characters (such as “Royalty Jct & York”) stay on one line; longer names split at the word boundary nearest their midpoint into two centered lines, retaining the full name instead of truncating it. The first line keeps the single-line top inset, and the second line extends downward. Single-word names remain intact. Tile annotation text declares its central baseline directly, rather than relying on an SVG group baseline, so WebKit and Chromium both center fixed and staged revenues in their backgrounds. This presentation is shared by live and historical maps across titles.

The zoom wrapper does not permanently promote its content with `will-change: transform`, allowing vector content to repaint at the settled zoom scale. This is an internal rendering change with no host-bridge API change; UI artifacts bundling ScalingWrapper must be republished to adopt it.

The track picker keeps its entire overlay in a persistent compositing layer above the transformed map, including tile choices, placement cost, and accept/cancel controls. Its stacking order must remain stable during and after entry animations, dragging, and fullscreen transitions. TOP and 1889 UI artifacts need republication to adopt this Safari rendering workaround; game logic and the host bridge are unchanged.

In the non-pane layout, the round and Undo header stays within the same column as the action panel and map. Phase and turn controls wrap when they cannot fit together, and long company/player names wrap within their group. Pane-layout header alignment is unchanged.

Wheel-event trackpad pinch (Ctrl-marked wheel events) uses a 0.006 zoom coefficient, independently of ordinary mouse-wheel zoom at 0.003. Touch-distance pinch and native Safari gesture scaling are unchanged. This internal shared-wrapper change requires republication of consuming UI artifacts to adopt it, without host-bridge changes.

TOP imports its Tailwind stylesheet from the production runtime, with generated rules scoped to `[data-game-ui="the-old-prince"]`, matching the independent artifact pattern used by Bus and Indonesia. The development page must not be the only stylesheet entry. Republishing the TOP UI artifact adopts this fix without a Site Frontend or host-bridge change.

### Concession private tokens

TOP supplies tokens for Mainline and Shortline Concessions from the companies
currently assigned those roles. Auction offer icons, bidding cards and private
description cards share those appearances; cards place the token at the upper
right. The association follows displayed state, including history. Other privates
and titles keep their existing presentation unless they supply a token. This is
UI-only metadata and does not infer a universal concession or formation rule.
Concession descriptions start by identifying the president’s certificate and
the actual assigned company, then retain the closure conditions. This descriptive
text lives in TOP’s private rules module; the icon metadata lives in its UI.
No host-bridge member or gameplay rule changes.

Operating-history footnotes wrap within the table’s available width and do not contribute intrinsic width; income and payout tables remain centered beneath the full-width controls strip.

Auction offer icon buttons reserve a fixed 26px square for both company tokens and private abbreviations, with a 9px gap before the name. The button’s width is explicit so Firefox and WebKit do not size it from the abbreviation text while its icon overflows.

TOP’s Royal Agricultural Society and Railcar Ferry use the Mainline token and begin with ‘Includes one share of [company].’ Mainline and Shortline concessions begin with ‘Includes the president’s cert for [company].’ Shared private cards split descriptions on blank lines and render explicitly double-asterisk-delimited introductory paragraphs in bold; other paragraphs remain regular text.

TOP exchange privates Merchants and Co., Vernon River Bridge, and Shipbuilding use the assigned Shortline company token and a bold opening paragraph: ‘Includes one reserved share of [company].’ Ice Boats uses an outlined token with a large question mark because its exchange target is chosen from eligible companies. The same appearance is used on private cards and auction icons.

Titles may mark a private through their presentation with a company's token, a shared tile symbol, a terrain icon, a picture of the tiles it lays, or an image of its own. The session resolves company tokens to the current token art, so the published-artwork toggle applies, and tile symbols to the current tile appearance's ink and paper; images draw as supplied. 1832 marks Cotton Warehouse and Atlantic Shipping with the Cotton and Port tokens they place, and London Investment with a filled question-mark token, because its free share's company is chosen later. 1889 marks Dôgo Railway with the Iyo Railway token, its exchange target, and Mitsubishi Ferry with the port anchor, on their cards, auction rows, portfolio rows and private purchase lists. TOP's role-dependent tokens remain its session override.

Map markers may carry title-supplied art in place of their text label: an image drawn across an unplaced hex (TOP's Vernon River Bridge) or a shared tile symbol drawn at the marker position near the lower edge, with the marker label as its hover title. Images appear only on unplaced hexes in the generic presentation. Symbols follow text-marker visibility: unplaced hexes in the generic presentation and placed tiles in either presentation, except where the placed face already shows that symbol; unplaced hexes on the published board show its printed markers. 1889 draws its four eligible port locations with the same anchor as the port tile rather than the word Port.

Private exchanges in a stock round, and private powers a player who is not active may use, appear in a centred strip beneath the stock action strip, labelled with the private, prefixed with the owner's name only when it is not the viewer's own, each with a compact Exchange button carrying the receiving company's token. The same button sits beside the private on its owner's player card whether or not it is their turn; an active player exchanges from this strip during a stock round, or from Use privates during an operating turn. A player the game is not waiting on uses the sequenced out-of-turn exchange; an active player uses the ordinary one. In local hotseat the controls act for the owner directly.

A title's own private action (`titlePrivateAction`, 1828's Exchange M&H in an operating round) leads the same strip for a player who is not on turn: one button with the title's label, pressed while what it opens is open, and disabled only while an action is submitting. On the player's turn the strip leaves it out and it stands with Buy privates and Use privates instead.

The same strip offers a player who is not active their off-turn private tile powers during a stock round, labelled with the title's tile prompt (an active player uses the ordinary private power controls instead); choosing one hands placement to the map's private-lay picker, and the strip shows "Choose a location on the map" with Cancel until the lay is committed. The owner's player card has a compact Use button beside that private. A player who may request a Private Power Window sees a "Place before next company" toggle when they cannot use the power right now, or while a request stands so they can cancel it (pressed while it stands); after a drop it shows "Placement request dropped" with the reason, as autobuy shows its stop. Requests and drops are history bookkeeping and never appear as history entries.

When another player's exchange or private tile lay arrives, a short notice naming the player and effect appears at the top of the action area for six seconds, with a dismiss button. Notices never appear in history views or local hotseat, and only present arriving Actions.

Auction share cards use the issuing company’s token in their upper-right corner, including each numbered PEIR share. Auction lists, pile popovers, and active bidding cards share the same lot token resolution.

Schreiber and Burpee Construction uses a yellow straight-track tile icon, exported from the standard tile 9 geometry and classic palette, in auction lists and the card corner. Card titles balance within 22ch so this long title occupies two lines.

TOP private closure and forced-exchange conditions appear in the final paragraph. Phase references in that paragraph, and in phase chart notes, use the title-supplied phase colors and shared TrainBadge wherever the text names one of the title's phase ids after "phase" or "at", or later in a list or range; timing text and exceptions remain intact. Introductory bold formatting is explicit, so splitting an ordinary description does not make its first paragraph bold.

The auction offer table centers within the action panel when narrower than the panel. It omits the redundant player-name / offer-instruction heading; the round header retains acting-player context.

Auction offers and waterfall lots share one table stylesheet: compact 3px vertical cell padding and no horizontal row dividers.

Player headers hold no format control and are 37px high.

Expanded private-company headers retain the “Income” label; compact cards omit the complete private header row and append “ / OR” to each private income amount.

Player-card private rows leave zero income blank, including its / OR suffix; the private’s value remains visible.

The card format uses the existing optional preference host API without changing its interface. It is shared presentation across the researched family, independent of title-specific ownership or turn-order rules.

TOP X/T labels apply from yellow onward. Its yellow tight/gentle X/T city tiles have 20 revenue and unlimited supply; other yellow tiles are also unlimited except the single straight and two each of the double-dit tiles. The manifest displays ∞ and the tile library says Unlimited.

The manifest groups yellow tiles by label: plain, T, then X, preserving the existing simplicity order within each group.

The spreadsheet leaves up to 20px below its controls strip when vertical room permits. This space shrinks to zero before the sheet needs vertical scrolling; controls remain directly below the tabs.

### Table color theme

The table always uses dark mode, with no theme toggle. Existing saved theme
preferences remain accepted for older UI Artifacts but do not affect this UI.
Dark mode uses table-scoped surface, text, border, focus, and interaction colors.
Popovers and dialogs inherit the table
palette, including phase/depot charts and historical maps. The map surround is
darkened, while tile colors, map artwork, stock-market cells, company tokens,
player colors, and train/phase badges retain their gameplay meaning.

TOP and 1889 require updated UI Artifacts for the dark-only presentation.
The host API, Logic schema, and serialized Game State are unchanged.

In dark mode, phase-colored history interstitials, round-index entries, and phase-change rows use canonical phase colors at full strength, including split-color round backgrounds. Their text adapts to the phase color instead of tinting the color to match the dark surfaces.

Canonical phase colors also apply to all train/phase badges, purchase buttons, header/depot indicators, private-card closure badges, charts, and company panels in dark mode. Saturation, dimming, and hover filters must not alter these semantic colors.

Dark-mode history interstitial borders match the dark table background, leaving the canonical phase fill prominent without bright separator lines.

Operated companies dim as a whole in both themes, including their train badges. This intentional completed-state dimming is an exception to preserving phase colors at full strength in dark mode.

The ownership spreadsheet outlines the current player row and operating company column in player-row orientation; reversed axes outline the current player column and operating company row.

### Initial preference loading

The table waits for the initial player preference request before rendering its contents,
using a dark canvas while pending so a saved dark theme never paints the light default.
A failed request or an older host without the preference API settles to the existing
defaults. Background preference refreshes keep the table mounted; an account change
waits for that account's preferences. This correction requires updated TOP/1889 UI
Artifacts, with no Site Frontend publication, Logic, or host API change.

### Sidebar layout

Below 1024px, Players/History/Chat start in the left sidebar, with the history
controls above them at 640px and wider (on phones they sit above the table). The
title's game information is not shown there; it is the optional Game info tab.
Player cards remain stacked vertically in the sidebar. P/H/C select those tabs
wherever they are. The action area belongs to the tab workspace.

Below 1024px the view tabs stack beneath the action area and keep at least half the
viewport height, so the board stays usable when the action area or an expanded
operating-order card grows; the game column scrolls to reach it instead of
squeezing the board. In every action state the stacked action area takes its
content height, with no viewport-height cap or internal vertical scroll area, and
no action content extends over the view tabs. On phone widths (below 640px) the game column has no
horizontal padding and reaches the screen edge.

On a phone the table scrolls sideways between the sidebar and the game column. A swipe
over a sideways scroller inside it (the spreadsheet and operating history, the
operating-order chips, the one-row company cards and their detail columns, the phase
charts, a history round's operating order, the stock-round buy row, the pane tab strips) scrolls that scroller and stops at its edge,
fling included; a swipe that starts with it at its edge moves the table instead, both
ways, until the finger lifts (`chainSidewaysScroll`). This holds whenever its content is
wider than it; content that fits leaves touch native. The operating-order chips'
`overscroll-behavior-x: contain` still keeps trackpad and wheel scrolling inside them.
Verification is manual, including a real iPhone swipe.

Below 1024px the stacked view tabs and the sidebar tabs are the two panes of one
`TabWorkspace`; the sidebar is its fixed pane. Neither pane splits or drags tabs,
and the view tabs' pane cannot be deleted. The sidebar's menu deletes it: its tabs
join the end of the view tabs, the table becomes one column, and at 640px and wider
the history controls move to the top of the game column. A phone's single column
keeps 8px padding on both sides. While the sidebar is deleted, a left / right split
icon at the top of the view tabs' menu, where pane splits go, adds it back with the sidebar's initial tabs that are among the view
tabs, moved out of them. Each pane menu closes its tabs and adds any tab that is in neither pane,
so a tab moves sides by closing it in one and adding it in the other. Closing a tab
keeps the menu open; adding one closes it. A tab keeps its scroll position while
other tabs are switched, so History stays at its newest entry. Each row under
Current tabs has a grip: dragging it up or down by finger or mouse slides the other
rows aside and reorders the pane's tabs on release, and Arrow Up/Down on a focused
grip moves its tab one place. The order saves with the arrangement. On load each pane shows
its first tab, unless a flow that brings the map forward (such as a pending tile or
station placement) has selected Map, whichever of the two runs first. The default
applies once, the first time the tabbed layout appears; later resizes keep the
current selection. Map (Board
when the title has board areas) stays in the view tabs and cannot close. By default
the view tabs hold Map, Spreadsheet, Companies, Tiles, and Market (without board
areas), and the sidebar Players, History, and Chat (Chat only where chat is
available); Player Aid, Depot, Stats, Market (with board areas), and Game info (when
the title supplies game information) are optional.
The sidebar keeps the tab icons and the unread-chat dot, with the phone tab spacing
at every width so the three tabs and the menu fit its 320px. A new chat message
raises a toast unless Chat is the shown tab of its pane. The arrangement,
including a deleted sidebar (`sidebarDeleted`), saves to the `tabbedLayout` family
preference, separate from the paned `paneLayout`.

### Splittable table workspace

At widths of 1024px (64rem) and above, Actions, Map, Market, Spreadsheet and
Tiles use the shared splittable `TabWorkspace`, starting as Big Board (see Named layouts).
Dividers are draggable; Actions can move, merge, and reorder like any other tab. Each header offers horizontal (top/bottom)
and vertical (left/right) split buttons. Any pane may split in either direction repeatedly, up to sixteen panes total, while each is
left at least 100px wide and high; a control that cannot add a pane is disabled and says why. New panes start empty with “Drag a tab
here”. Dragging a tab moves it without duplicating it; emptied panes remain usable.
All split dividers support pointer capture and arrow keys, Home/End, with ratios
limited to 5–95%. Alt+Shift+Left/Right moves a focused tab between panes. M/K/S/T/A
activate the corresponding tab in whichever pane owns it.

Panels stay mounted at stable DOM locations while their rectangles and visibility
change, preserving map camera, spreadsheet axis and component state. Workspace
layout is a saved family preference. Below 1024px, Actions is an ordinary
content-sized area above the four fixed view tabs, with no split/delete/drag controls.
Crossing this breakpoint remounts the view layout; returning to wide restores the saved or pending arrangement. Previously stored spreadsheet split preferences remain accepted
for compatibility but no longer control the workspace. Persisting layouts requires updated Logic preference schemas and UI Artifacts; the host API is unchanged.

Below 1024px the sidebar retains its existing Players/History/Chat tab appearance.

The player-row spreadsheet highlights the active player(s) from the displayed
financial state with an outline only in both themes. History therefore
uses its viewed turn. Pool and portfolio-company rows are excluded, and company
rows receive the operating-company outline when the axes are reversed. In the player-row orientation,
the currently operating company column has a continuous outline from its header
to the final statistic. Neither outline tints the cells.

Workspace tabs can be reordered by dropping before another tab. A pane's options popover
begins with the open tab's choices (see Tab settings), then the split buttons, Current tabs, and Add
tabs. While multiple panes exist, it ends with a
Delete pane item in the table's negative color (`--rail-negative`). Deleting one merges
its tabs into its sibling and expands that sibling without remounting tab content.
The last pane cannot be deleted. Workspace headers use a compact 35px height.

The map tile picker uses Map’s active state within its own pane, independent of
the last globally selected tab. Moving or selecting a tab in another pane must
not suppress tile selection overlays on a still-visible map.

At 1024px and above, Game info and Players/History/Chat occupy ordinary panes
in the same workspace as the other views. All panes share the sixteen-pane limit.
Their shortcuts select the tab in its current pane. Below 1024px the original
three sidebar tabs remain unchanged. Chat mounts when active, so merely rendering
a hidden Chat tab does not mark messages read.

### Turn attention

While the viewer must act in the live game, the action area carries a turn signal in
the table's focus color (`--rail-focus`, the active player card's outline) with
`--rail-surface-inset` ink. It is absent in History View, during exploration, after the
game ends, and for spectators or players waiting on someone else; those positions keep
the unchanged waiting view.

At 1024px and above, the pane showing Actions fills its header and appends a bold
"· Your turn" to the tab label; the tab's accessible name stays "Actions" and the turn
is its description. A 2px frame without a top edge surrounds that pane. It is a separate
layer above the pane dividers, because a divider's line covers a fractional last pixel
of the pane before it. It takes no pointer events, so dividers still drag beneath it.
When Actions is a background tab, the tab alone shows as a filled chip.

Below 1024px there is no pane header: the round header fills instead (no "Your turn"
text, which would push Undo off a 390px screen), and a 2px frame runs from it around
the action body, stopping above the operating-order carousel. Neither layout changes
height or position when the turn arrives: the round header's left padding and the space
above the game-information strip are the same on every turn.

### Since your last turn

When a stock-round turn comes back to the viewer, the top of the current action shows
"Since your last turn": the other players' decisions since the viewer last ended a
stock turn, in the history panel's wording, one line each with the player's dot. A run
of passes folds into one line ("Casey and Drew passed"). Decisions made by standing
instructions read the same as any other. It shows only with the turn signal above, so
never in History View, exploration, after the game ends or for spectators. On the
viewer's first turn in a stock round it starts where the round began, so it never reaches
back into an auction or operating round, and is absent when no start of the round is
recorded. It goes away once the viewer acts in the turn. An answer the viewer gave off
turn, such as a purchase response, does not shorten it.
A company that floated since then has its own line, its token beside the history
panel's flotation text with company names in their history abbreviations.

The recap folds out of the way once the viewer chooses an action (`chosenStockAction`:
an open stock menu or title panel, or a title's decision that takes the panel), leaving
a "Turn recap" button in the panel's top right corner, which stands there as "Hide"
while the recap is open. A press overrides the automatic fold for the action then
chosen, and only for the recap on show: the next turn's opens again. Folding moves the
recap out of flow, so the panel below takes its place at once, while it shrinks and
fades toward the corner; opening puts it back in flow and it grows from the corner.
Both animate only `transform` and `opacity`, and reduced motion skips them.

### Saved pane arrangements

`paneLayout` is an account preference at 18xx family scope, with a versioned compact
JSON layout: `{v:1, sidebar:[tab IDs], main:node}`. A node is an ordered tab-ID
array or `["rows"|"cols", firstPercent, firstNode, secondNode]`. Active tabs and
runtime pane IDs are not stored. Divider percentages are rounded to integers.
Unknown/duplicate tabs are removed, missing tabs restored, ratios clamped, and
invalid or oversized trees replaced by defaults. Future versions display defaults
without rewriting the stored preference until the user deliberately edits layout.

Only completed structural edits, divider releases/keyboard changes, and tab settings notify
the save controller. Saves debounce for three seconds and show nothing; a failed save raises
the "Preferences: …" toast and is tried again at the next change or load. A local
account/family recovery copy protects pending edits on reload; it is applied only when its
baseline still matches the account preference. Narrow layouts do not modify the saved layout.
Failures retain the layout and recovery copy. Account changes cancel pending timers.
Nothing is saved while the preferences could not be read (`TitlePreferences.unavailable`), so
a layout this table never loaded is not replaced.

### Named layouts

In the pane layout the gear panel opens on its Layout tab; Look & feel is the other.
`exampleLayouts` supplies the examples: Big Board, where a player who has arranged nothing
starts, Familiar, Action Central, and Finance Nerd. A title without a board shows its Map in
the Board's place, and tabs a title lacks are dropped. A player keeps up to two layouts of
their own, which they name, rename, and delete.

- An example never changes. Rearranging one marks it Changed, offering Save as new and Reset;
  choosing another layout meanwhile asks Save as new, Discard, or Stay.
- A layout of the player's own saves as it is rearranged. Deleting the one in use goes to
  Big Board.
- Panes arranged before layouts had names show as "My layout" and are kept as one of the
  player's own when they next choose, save, or delete a layout.
- A player who never arranged panes gets Big Board's tab settings, except those they had
  changed from a new player's.

`paneLayout` stays the panes in use, with the additional `layoutId`, `settings`, `changed` and
`leavesTabs`; older UI Artifacts ignore all four. The player's own layouts are `savedLayouts`
(`{v: 1, own: [{id, name, layout}]}`). Both are written in one preference save, worked out
from what is stored when it is written (`ownLayouts`): edits to the own layouts are applied to
those stored, and panes of an own layout being replaced are kept in it. So a layout saved in
another window or on another device is not lost to a write here; where both rearrange the same
layout, the later write stands. Panes wider than eight are refused, and replaced by
the default until rearranged, by an 18xx UI Artifact older than these layouts.

A player who has not seen the layouts gets a note under the gear (`LayoutHint`), with the gear
outlined. See the layouts opens the gear panel and Got it closes the note; either, or opening
the gear, keeps it from showing again in any 18xx title (the `layoutHintSeen` family
preference). It takes no focus, blocks no play, and shows only in the pane layout and only
where having seen it can be saved. Focus goes to the gear as the note closes.

### Round focused tab

The Layout tab also picks the tab focused in each kind of round, for every layout: opening
auction, stock, operating, and merger and other rounds (any round a title adds). The choices are Board or Map,
Companies, Entities, Spreadsheet, Leave as is, and Privates for the auction; the defaults are
Privates, Companies, Board or Map, and Companies. Panes arranged before rounds focused tabs
default to Leave as is, as does a layout made of them (`leavesTabs`). The tab is activated, if it
is open, when the kind of round begins, on load (unless a decision has just opened the map), when a layout is
drawn, and while stepping through history. Choices made are the `roundTabs` family preference. A tab picked during the
round stays picked until the next kind of round.

### Tab settings

A tab's menu begins with choices about its content, under a Split pane heading when the menu
can also split the pane: Players and Entities (card format, which they
share), Entities (Columns, Tint unless the columns are plain, and Rows), Companies and Privates (Narrow or
Wide, Wrap or One row), History (View, without Auto on narrow screens, and Order), and Spreadsheet (Rows). With the Unstarted
switches of Companies and Spreadsheet, they are the layout's tab settings and are saved with
its panes. `tabSettings` fills what a layout lacks from the family preferences that held the
choice before. Narrow screens keep one set of their own, `tabbedSettings`, filled the same way
from the tabbed preferences, so a choice there never changes a pane layout's.
Entities had no earlier preference: without its own settings it draws a tinted tray that wraps.
A UI Artifact from before those settings drops them when it saves a layout or a tab setting.

### Entities columns

`EntityColumns` owns how a player's column is drawn around the player and company cards:
plain, on a tray, as a lane headed by the player card, or joined into one card. Wrap moves whole
columns to another row. With Tint on, the surface, edge and lines take the player's color in
proportion to Card tint, none at 0% and at most 60%; the No president column stays neutral. Plain
and Tray leave the active player card its own outline. Lane and Joined clear it and outline the
whole column in the focus color, over any tint. Joined removes the company cards' borders, so a
card's hover and open-choices cue is an outline inside its edge instead of its border color.

Each divider offers Swap sides, exchanging whole branches (including nested
panes) while preserving their sizes. The resulting layout is saved normally.

Swap sides is hidden and does not intercept clicks until its divider is hovered
or focused. It stays visible while hovering the button and is keyboard focusable.

Where the current-player row crosses the operating-company column, the cell has
no highlight edges. Row and column outlines join as one cross-shaped boundary,
without tinting the intersection or drawing an internal box.

Player cards use one horizontal, scrolling row of 310px cards when their pane is
at least 660px wide and wider than it is tall; otherwise they stack vertically.
The layout follows the actual pane dimensions, including resizing and tab moves.
In Actions panes, the operating-order footer stays at the bottom while action
content scrolls above it. Expanded order details may scroll within the footer.

In the splittable workspace, spreadsheet tables (current holdings, income and
payouts) fill the pane horizontally with no gap below the controls. Narrow, non-paned layouts retain the centered
intrinsic-width sheet. Controls remain centered and oversized tables scroll.

Pane headers offer Add tab or widget. The catalog moves existing tabs without
duplicating them, and adds absent optional tabs.
Optional tabs are excluded from defaults and missing-tab recovery, but retained
when present in saved layouts. Operating Order is the first optional widget; in
the wide layout it replaces the Actions footer, and Big Board opens with it. The
original narrow layout retains its operating-order strip.

Operating Order shows the order under way, and the upcoming one between operating rounds, as a
pane and as a strip.

Operating Order, Game info, and Players can be shown as a strip. The Operating Order strip grows to show its overview dots when its chips
overflow, and opens a company's card over the panes beside it; while a card is open, moving to
another chip moves it there. The Players strip shows the player cards in one row with no
header, as tall as the tallest.

Privates is an optional tab with every private company as a card: its owner, bids, income and
value, and what its power has done, with closed ones last and dim. During the opening auction
the player on turn bids or buys there: clicking a card they may bid on opens its bid at the
bottom of the card, a private sold as it stands has its buttons there, and the private being
bid on names its high bidder. The choices are the auction modules' own selections, so the
action panel shows the same bid and Undo drops it. Passing the turn stays in the action panel.
1822's bid boxes, 1860's own auction, and 1846's draft are taken in the action panel only.

Log is an optional tab with the list history and the chat together, each message before the
first line recorded after it, newest last, with the message box below. It has no settings.
Showing its newest line reads the chat.

The list history gives each action a line under its round's heading, which sticks as the
grouped history's do. `historyLines` credits a line as the action panel does, to the company
whose operating turn it was or to the player, with the viewer as You, and a line starts each
operating turn with who operates the company. A line whose action the Historical map viewer
can show opens it; nothing in the list moves the history cursor, and place names focus the
live map. A run with no routes has nothing to show and is not a control, here or elsewhere.
A line gives everything the grouped history's entry does, with table-wide events called out
below it; a System Action that nothing describes has no line. Both histories and the Log read
one `TableHistory`, which replays the recorded states once for each displayed state, while
History is open or Log is showing. Verification: `historyLines.spec.ts`, `privateCardAuction.svelte.spec.ts`
and `tableLayouts.svelte.spec.ts`.

Stats is an optional tab charting each player's wealth: one point for the starting
cash, then one at the end of each finished round (opening, stock, operating and the
title's own rounds), never one per operating turn and none for a round still being
played. Lines take the players' colours and end in their names. Hovering a round
shows its name and every player's wealth, highest first. The chart follows History
Navigation.

Pane headers consolidate splitting and adding/moving tabs into a compact options
popover anchored below an ellipsis button, which is the only header control.

The options popup uses a consistent compact width, with split icons followed by
Current tabs, Add tabs and Delete pane sections. Add tabs is always visible when tabs can be added;
there is no separate plus button.

The Add list contains only tabs absent from every pane. Already placed tabs move
via dragging, not the catalog. Hide Add tabs when no absent tabs remain.

The options dropdown lists the pane’s current tabs with individual close buttons.
Actions is protected and never closeable. Closed tabs become available in Add.
An optional `closed` list in saved layouts distinguishes deliberate closures from
missing newly introduced tabs; protected tabs ignore entries in that list.

Spreadsheet row/column emphasis is a continuous, noninteractive SVG layer over the
ownership table, measured from rendered rows and columns. Cell and section dividers
do not interrupt it. Resizing, content changes, axis swaps, and active-owner changes
remeasure the outline; intersecting player/company edges remain omitted.

In a workspace pane, the action surface fills the available width and remaining
height beneath its action strips. Content scrolls when the pane is too small;
the original narrow-screen action area retains its content-sized height.

18xx supplies tab content, responsive layout policy, preferences, and a mapping
from railway colors to the base TabWorkspace theme. The reusable workspace itself
has no 18xx dependency; its v1 saved layout format remains unchanged.

Auction history headers use a subtle 15% tint of the offering player’s color over
the theme surface; auction names have no dots. Auction history cards have no outer
border and use square corners, including the tinted header. Each player-attributed
stock-round action and pass has its own line, untinted, with a dot in the player's color
before their name in bold, the viewer's as You. The description and its values stay
regular weight. A player-attributed stock description starts with a lowercase verb after
the player name; one that opens with a company keeps the company's name as written. Every title names each company three ways: its printed full name, a
short name (the full name without a closing Railroad, Railway, Company or Transportation
unless only one word would remain, or a title-given one such as BNSF or PEIR) and its
initials. Play text uses the short name; private cards and their popups keep the full
name. History descriptions name corporations by their initials and privates by their short
name; operation headers use the short name. Automatic flotation names the company without a player
name or player tint and places its company token beside both the flotation
summary and detail. Stock sales remain separate recorded lines. Both use the
viewing player's palette.

Players/History/Chat uses the standard workspace tab spacing in pane mode. The
original non-paned sidebar spacing is unchanged.

In pane mode, all views share one unrestricted workspace, starting as Big Board (see Named
layouts). History controls remain above the workspace. Every pane supports ordinary split,
resize, swap, tab transfer, and deletion; only the Actions tab is protected.
Below 1024px the original fixed sidebar/action/view arrangement remains in use.

Table layout version 2 retains the base v1 wire format and adds a caller-owned
version marker. Legacy main splits and ratios survive migration, with former
sidebar tabs promoted into ordinary panes. At seven/eight legacy panes, combine
the added tabs into one/a surviving pane respectively, as was done when a layout held eight
panes, without discarding tabs or existing dividers. Existing valid saved layouts
win over the default when returning to pane mode. This needs updated TOP/1889 UI
Artifacts only, with no host bridge or Logic schema change.

The pane-mode history navigation and round header share one bottom border
across the workspace width. Game info keeps an eight-pixel inset inside its
game-information button so its contents do not touch the pane divider.

Player portfolio headers share the auction header’s 15% player-color tint in both
compact and expanded views and both themes, except in tinted Entities lanes and joined columns,
where they take the column's stronger tint. Non-player portfolio headers retain
the neutral surface.

Spreadsheet player-name header cells use the shared 15% player-color tint: row
and column headers in ownership views and player-group headers in income history.
In ownership views that tint runs across the player's financial cells; share
holdings where company rows or columns cross the player's stay neutral like other
holdings. A player header carries a 3px bar of the
player's color on its leading edge instead of a dot. A controlled portfolio such
as Union Bank takes its controller's tint without the bar. Income history tints
each player's data columns; its metric header row stays neutral.

Company/pool headers use the raised label surface. The available pool is neutral,
with every second pool row or column one step lighter in its data cells only.
Share value uses a faint turquoise as market-derived data. Shares held by players
and controlled portfolios, and company cash, trains, tokens, and last run, sit on
a recessed darker fill.
Sold-share rose takes precedence over any fill, and hover lightens whatever fill
is beneath it. Cells where player financials would cross the pool or company
financials are never populated: they show bare table background with no dashes or
rules, bounded only by the section dividers that border real data. The table's
bottom edge uses the same section divider beneath populated cells only.

Section dividers are 2px and cell rules are faint 1px lines; a header receiving
an ownership connector omits its leading rule. Row headers stay pinned during
horizontal scroll and carry the first divider. While a company operates only
that company is outlined; the active player is outlined otherwise. The outline
stays visible over these fills in either orientation, and pinned headers cover
it only while the sheet is scrolled.

Company cards echo the spreadsheet: the cash cell uses the recessed fill, the
value cell the faint turquoise, and investor rows carry their player's tint to
the card's left and right edges. Corporate investors follow the player who
controls them. Their shareholding section is headed Owners; player cards keep
Ownership for what a player holds. The right of a started company's Owners heading
carries its status: an amber UNFLOATED until it floats, then a cream SOLD OUT while
it is sold out by the title's own rule. Closed companies show none.

Player cards in workspace panes start 10px below the pane header, matching the
10px gap between cards in both vertical and horizontal arrangements.

When Map and Market are visible in separate panes, F toggles Map fullscreen only.
Market accepts F when Map is hidden or closed; its fullscreen button remains
available in either case. Visibility is checked when the key is pressed, so tab
transfers and remount order do not change shortcut priority.

Expanded Map/Market views render above all workspace panes and dividers through
the shared wrapper’s modal browser top layer, preserving mounted content on exit.
Fullscreen blocks background pointer input, focus, and table keyboard shortcuts.

The unified pane-mode history/round header uses the same 15% player tint for the
single active player in its displayed state, including history navigation. It
remains neutral when no single player is active. The tint and bottom border span
the screen width. Panes reach both screen edges without outer side padding; header
controls and Players pane content have an internal 8px side inset. Phase badges retain canonical colors.

Player Aid is a default table tab after Tiles, movable and closable like the other reference views. It shares the phase chart, train roster, and notes with the phase popup, uses the viewed phase, and stacks its tables in narrow panes.

In pane mode, Chat has no outer border or rounded container corners. Its message composer retains its input styling.

Player Aid and Depot share a live train roster: Remaining shows the depot's stock, ∞ for unlimited trains; currently available nonempty train types are highlighted and exhausted types dimmed. Depot is an optional tab, absent from the default layout and available through Add tabs.

Fullscreen and historical-map modals use the shared wrapper’s pre-paint dimension fitting, including the initial route focus, so opening them does not expose an intermediate scale or position.

Companies is a default table tab after Spreadsheet. It displays the spreadsheet's
started, open share companies in the same title-supplied or start-action order,
using the existing 200px vertical CompanyDetails cards. In pane mode, cards wrap
left to right into as many rows as fit the available height, accounting for actual
card heights. When those rows cannot fit the pane width, the pane scrolls horizontally.
Non-paned layouts retain a single horizontal row. Cards retain their width. Both
views derive their company list from the displayed state and history position.
The tab participates in the existing workspace move, close, and saved-layout
recovery behavior and is also available in the narrow layout. TOP and 1889 need
updated UI Artifacts to adopt it; no Logic or host contract change is required.

This presentation reuses the existing company/share distinction across the
researched family: private companies remain in portfolios, while minors,
formations, and title-specific company sequences retain the spreadsheet's
eligibility and ordering. The variation catalog's differing company structures
(1822 minors, 1824 formations, and TOP split companies) require no new rules or
card interface for this view. TOP's supplied ordering and 1889's start ordering
exercise the two supported ordering paths.

Titles may explicitly include existing share companies in Companies even when they
have no start action or started flag. Explicitly included companies follow the normally ordered companies. TOP places
PEIR last. Card headers use the company's short name (PEIR for TOP's PEIR), with the
full name on hover.

Company cards with numbered shares show certificate numbers before share counts
in each ownership row, keeping the count in the rightmost column.

History View has no table-level indicator. The hosted site marks it above the Game UI
for every title: the vote strip for seated games and the hotseat panel for hotseat
games.

Round interstitials expose their entire surface as a keyboard-accessible jump to
the recorded final action, without clock icons. In History View, the current
round interstitial and its most recent company header each have a separate return-arrow button using the exploration return
glyph. The company arrow sits immediately after the company name, above the player
name. It returns to the current game through history navigation, preserving any
active exploration. Busy-state navigation guards apply to both controls; returning
live removes the arrow and the history strip. Company headers share the full-surface jump target without a clock icon; auction headers retain their existing behavior.

### Published board presentation

The picture button beside Undo is available only when a title supplies board
artwork. It switches this client's table between generic and published
presentations, with a pressed state and an accessible label describing the next
choice. The publishedArtwork title preference persists the choice for that title
only, never for the 18xx family, and defaults to off; it needs updated Logic and
matching UI Artifacts, with the Logic released first or together, since the backend
rejects the unknown key and the toggle reverts. A title without artwork reads as
generic whatever is saved. The choice creates no Action, changes no other player's
view, and retains any Action Selection and map selection. Any change of the saved
value, including one from another window or a rejected save, fits the selected
presentation's full bounds.

The image renders at its native dimensions behind laid tiles, station tokens,
routes, placement masks, hit targets and selection highlights. Unlaid hexes remain
transparent; printed labels and track are supplied by the image. The diagnostic grid is hidden in artwork mode; selection and focus highlights
remain visible. The same image-to-map mapping must determine
rendered positions and focus rectangles. The image never supplies game identities
or pointer hit targets.

History View, historical-map dialogs and Undo use the selected presentation with
their displayed map state. Existing masks, route emphasis and selection precedence
continue to apply. The Game Session reads the presentation choice from its title
preferences; the table fits the map when it changes; MapScene owns the background
and overlay composition. No Game Session transient value is added.

Browser verification switches modes with a track selection, commits a lay, steps back
and returns to Live View, then undoes the lay at desktop and mobile widths. The
image remains visible while tiles follow the displayed state. A title without
artwork retains its generic map and has no picture button.

Train-income row hit targets are confined to the visible train and income cells.
The full row is a real button, including the income amount, with hover and keyboard
focus on that same button. It must never intercept adjacent actions such as Run
trains. WebKit browser coverage verifies route focus, Run trains and Undo for TOP
and 1889.

Stock sales, company starts and private exchanges share Buy’s vertical centering
and pane scrolling behavior, as does the root prompt. Company
choices show the owned share count at token size, followed by the token and the
price at Buy’s price size. Clicking a company with one owned share immediately
commits its legal sale. Other companies open legal quantity choices; clicking a
quantity commits that sale directly, without a confirmation stage. These explicit
clicks use the existing session sale path, including sale-block pricing, visible
state settlement, continued selling, and committed-action Undo.

Sale quantity choices are introduced by HOW MANY. Below the stock controls, a
compact SALES table shows each company token and total shares sold in the current
stock turn. It derives totals from visible committed sales since the last turn or
round boundary, follows Undo/history, and disappears when the turn has no sales.

At Actions-pane widths of 500px or more, the current-turn sales summary occupies
a 140px dark strip on the right, with a left border spanning the action content’s
height beneath the persistent action strip. The controls center in the remaining
space. Narrower panes and non-paned layouts retain the summary below the controls.

Stock action menus open only when the player chooses one, even when a single legal
menu is available apart from Pass/End turn: a lone option is rarely what the player
wants. After a buy or sale, the same menu reopens as an auto-sourced continuation
while it still has legal choices; Undo skips it.

This uses the variation catalog's stock-trading distinctions: title-owned buyer,
start, exchange, and split legality remain authoritative. It imposes no stock
sequence on titles without ordinary stock rounds. TOP and 1889 adopt this through
UI-only publication; Logic and the host bridge are unchanged, so mixed host/UI
versions remain compatible. Automated module coverage checks that a sole menu stays
closed, manual choice, Pass, and Undo.

Private exchange lists group equivalent certificates into one option per target
company, retaining a legal certificate identity for the submitted action. Different
private rights, players, share sizes, presidencies, numbered identities, sources,
and certificate-limit weights stay distinct. This is presentation grouping only;
title exchange eligibility and committed-action validation remain authoritative.
The stock action list and private-company cards use the same grouped options.
Module coverage checks duplicate ordinary shares, distinct companies, numbered
shares, and confirmation of the selected target.

Live spectator and non-active-player action panels label the latest recorded event
LAST ACTION across auctions, stock rounds and operating rounds, without a second
phase-status title such as Auction bidding. The heading has 28px of separation
below the player-turn line and appears only when an event is available. In pane
mode the turn line and event form one vertically centered block below the disabled
action strip, using the same layout behavior as stock controls. Narrow layouts
retain content-sized height; History View retains its position-status headings and uses the same pane-mode
vertical centering while navigating recorded actions.

Active operating controls use the same pane-mode vertical centering as stock
controls. Track, station, route, payout and train controls center as one block
with any associated company decision; the operating-step strip remains at the
top. Oversized controls scroll within the Actions pane, and narrow layouts keep
content-sized height. Both TOP and 1889 share this presentation.

Auction offering and bidding controls also center vertically in pane mode,
including TOP's stalled-auction fallback and 1889's waterfall auction. TOP's
branch-split editor uses the same centering. Negotiated purchase and track-consent
responses remain grouped within the centered operating controls. Tall lists grow
the scrollable action body; narrow layouts retain their natural content height.

History descriptions read recorded auction awards and company effects from Action
metadata. Historical balances, round headings, operating orders, and map previews
read states through Common's RecordedHistory; the family does not interpret engine
patch paths. Map previews retain their existing session lifetime and render owners;
the cached preview is invalidated by displayed state, action prefix, or map
presentation changes. Older records without descriptive metadata omit those
details; an auction resolution with no recorded outcome is labelled “Auction
resolved.” This adopts new Logic and UI artifacts together for all four 18xx titles,
with no host-bridge change.

## Title state in shared controls

A title session preserves its schema-derived State and hydrated State class through
Live View, History and exploration. Shared panels accept `EighteenXXSessionView`, which
exposes the family controls and displayed State without owning the title runtime or
renderer. Title panels retain their concrete session type. Both views refer to the same
session; action authorization, transient selection lifetimes, Back/Undo and visible
state publication keep their existing ownership and order.

## Bid boxes, separate revenue, drawn runs and track agreements

These interactions came with 1822 and are available to any title whose rules select them.

### Visual intents

- **Preparing bids.** In a stock turn of a title with bid boxes, each box the player may bid on
  offers its lowest bid. Pressing it prepares a bid there: the box gains a stepper with the amount
  between a lower and a raise control, and **Place bid** across the box beneath it. Pressing the
  lowest bid in another box moves the prepared bid there; Undo takes back one press at a time.
  The amount is also a field the player may type into. A typed amount that is a bid the player
  may prepare becomes the prepared bid at once; one that is not turns the figure red, shows why
  beneath it and disables **Place bid** until it is corrected. Boxes the player cannot bid on say
  why. **Place bid** sends that one bid as an Action. The turn then goes on, so the player may
  bid again, up to the title's bids in a turn, or end it with **End turn**; the last bid the
  turn allows ends it. The footer shows the player's free tokens, the cash their highest bids
  reserve, the prepared bid included, and the turn's bids so far.
- **Reserved cash.** Each player's card and their row of the ownership spreadsheet show the
  cash their bids hold back, as a small line under the cash: their highest bids in a title's bid
  boxes, or their reserved bids in an opening auction, the same figure the auction panel calls
  Reserved. A player with none shows no line. Companies never bid, so they have none.
- **Bid boxes on the board.** A title may draw its boxes as a board panel: every box and bid,
  with no bidding controls.
- **What is still to come.** Beside each kind of box, **N more in the stack** lists the stack in
  the order its lots will enter the boxes, under the heading, and hides it when pressed again; in
  the action panel and on the board alike, where the panel, list included, scales as a whole to
  fit its area and keeps its layout at every screen width. A title that deals each box from its
  own stack lists each apart, and names the lots taken out during setup beneath them.
- **Upcoming tokens.** A title may give a panel of its boxes each lot's small mark, as its
  token. The panel then lines each stack up under its row of boxes, labelled Upcoming, as players
  lay a stack's tokens out by the board: one mark per lot in the order the stack deals them,
  wrapping under the first mark. A mark names its lot on hover; on touch, **N more in the
  stack** names them all. A stack per box lines up apart, labelled with its box; an empty stack
  shows nothing.
- **Printed connections.** A layout may print a track as a spike from its hex side, also one
  that runs from side to side, which is spiked at its first side pointing toward the hex's
  middle; or leave it undrawn where the
  print shows the connection another way. An undrawn track, and a spike's far end, draw no join
  at the hex side. A layout may also print track that no route uses, straight or as a spike,
  where the print shows one connection as more than one track. A route is still drawn along the
  track it uses, drawn or not.
- **Printed hex art.** A layout may print its whole hex in ink, with its label, upgrade cost and
  printed text in the paper's colour; print text of its own, such as a city's name every
  upgrade repeats; print its upgrade cost as bare text after a currency sign; set a two-space
  city's spaces closer than touching, so one overlaps the other; and point its spikes in from
  their sides toward the hex's middle rather than at their stop. It may also print shapes past
  its sides: the map draws them in ink over the board beside the hex, in a layer above every
  hex, masked out wherever a tile is laid beside it, so a laid tile covers them as it covers the
  printed board.
- **Joined areas and draw order.** A view may join a laid tile's sides to the tile beside it, by
  the tile's definition, so a scenario overlay spanning two hexes reads as one area with no
  seam; and may draw named locations after all the others, so a station or values that stand
  across a side stay above the hex beside them.
- **Tiles that are part of the board.** A title may name tiles that stand on the map from
  setup. One that marks a hex as out of play draws nothing, and the board is fitted to the hexes
  in play. One with a name of its own shows it in place of the hex's. None is listed in the tile
  manifest.
- **What a held private keeps.** Where a title says what a private company keeps on its own
  charter, that is a muted line under the private's name on its holder's player card.
- **Stacks still to come.** Each kind of lot says how many are left in its stack; pressing that
  lists them, the next to enter a box first. Where each box fills from its own stack the list is
  one per box, headed by the box's number. Lots a title removed during setup are named beneath.
- **Revenue decided apart.** Where a run has revenue the company may decide apart from the rest,
  the earnings panel shows it above the payout cards with **With the rest** and each payout
  choice. Choosing one recomputes every card for the rest of the revenue, each card showing the
  whole dividend, what is retained and the price movement. The cards remain one press each.
- **Drawn runs held to the best.** Where a title lets a director redraw the best run found, a
  title may hold the drawn run to it. While routes are drawn the panel shows the most possible.
  A drawn run that earns less is refused with its own revenue beside the most possible and, where
  a higher subsidy would excuse it, the subsidy it would have to beat; **Run trains** is then
  disabled. A lower run that the higher subsidy excuses says what it earns and pays instead.
- **What a run pays beside its revenue** is called by the title's name for it, 1822's mail
  income, in the run table, the reduced-run messages and the history row; "subsidy to the
  treasury" where the title names nothing.
- **Attached rolling stock.** A train's row shows stock attached to it. While a train is chosen
  for drawing, **Attach … to this train** is offered under its row where another train carries
  the stock and more than one train could. There is no detach.
- **A run on no track.** A train that runs at one station is drawn as a ring at that station in
  its route colour. The map frames and lights that station as it would a route's hexes.
- **Track that needs agreement.** A lay that needs another player's agreement is confirmed as a
  request. Where more than one player's agreement would serve, the track panel names them and
  offers **Ask …** for each; the map's confirm control asks the first.
- **A station space that is no stop.** Its ring is broken where an ordinary space's is solid.
- **Several things in one history row.** An action that did several things lists each on its own
  line under the row, in the history list and in the last-action panel.

### Coexistence and precedence

- Prepared bids exist only in the bid panel of a stock turn; they cannot overlap share buying,
  which is another stock panel.
- A rejected typed amount belongs to its box. Stepping, typing a legal amount or preparing the
  bid in another box changes the prepared bid and so clears it.
- The separate-revenue choice composes with the payout cards: it never selects a card.
- A drawn run's own illegality is reported before any shortfall against the best run.
- A lay made with a private company's power is never a request for agreement in the track panel;
  the power settles it.

### Shared visual state

- **Prepared bid.** Meaning: the one bid the player means to place next, on one lot. Producer:
  the bid-box module, through the shared staged-selection helpers, registered with the session's
  local selections. Consumers: the bid panel, the footer totals and the players panel's bid
  lines. Lifetime: until it is placed; Undo takes back one press at a time before any game Undo.
  Validity: only while the player may place bids. Hidden in History View.
- **Rejected typed amount.** Meaning: text in one box's amount field that is no legal bid.
  Producer and consumer: the bid panel. Lifetime: until the prepared bid changes. It never
  reaches the session.
- **Separate-revenue choice.** Meaning: the payout chosen for the revenue decided apart; absent
  while it is decided with the rest. Producer: the earnings module, registered with the session's
  local selections, so Undo returns it to the rest. Consumers: the payout cards. Validity: only
  while distributing earnings of a run that has such revenue.
- **Route draft.** As before, with the train each piece of attached stock runs with. Undo drops
  the whole drawing.
- **Whom to ask.** Derived from the previewed lay; not stored.

### Render ownership

- The bid panel owns boxes, prepared-bid controls and the footer; a title supplies what a lot
  looks like inside a box.
- Tile artwork owns the broken ring of a station space that is no stop.
- The map owns the ring of a run on no track; the table owns framing it.

### Verification scenarios

- In a stock turn with bids on several lots, prepare a bid, then press the lowest bid in another
  box: the first box returns to its offer. Type an amount off the increment: it is red with its
  reason and **Place bid** is disabled; correcting it enables the button, and placing sends that
  one bid and leaves the turn open with **End turn**. Manual in a title's harness; the module's
  rules are covered by its spec, the turn's by the title's.
- With a run that includes revenue decided apart, choose a payout for it: the cards recompute,
  and Undo returns to **With the rest**. Manual; the evaluation is covered by the title's spec.
- For a company allowed to redraw, clear a train's route: the panel names the run's revenue and
  the most possible and disables **Run trains**; **Auto** restores the best run. Automated in
  the routes module spec for the standard and for the higher-subsidy excuse.
- After a lay that leaves a company running one station, the map stays framed on that station.
  Manual.

## Redo

### Visual intents

- **Offer:** `Redo` sits directly after Undo in the turn header and is always drawn.
  The two read as a pair: their hover areas touch and their labels stand closer to each
  other than to any other header control. Redo is enabled only when the session has a
  `redoableAction`, and never while the session is busy or in History View.
- **Press:** the undone Action is played again and animates as it first did.
- **Diverged Replay:** when the player undoes more than one Action and then takes a
  different Action, the `Redo` slot switches to `Replay` while `session.replayPlan` is
  set — visible and disabled when `runnableCount === 0`, enabled when at least one step
  is runnable (never while busy or in History View). Pressing `Replay` opens a popover
  below the button listing the remaining undone Actions with their descriptions; hovering
  a runnable step highlights the prefix through it, and clicking it replays that prefix
  in sequence. Every step can be individually removed (keeping the popover open while
  queued steps remain), `Clear` in the footer drops the queue, and undone `RunTrains`
  steps are automatically re-solved by the autorouter when an exhaustive solution is found, and optional construction completions (`FinishTrack`, `FinishStations`) are bridged automatically for the same operating company when reaching a later queued step.
- **Redo list:** when the Redo holds more than one Action, holding `Redo` (long press),
  right-clicking it, or pressing `ArrowDown` opens the same popover, headed `Redo undone
actions`, listing them in order; a plain press still redoes one Action. Clicking a step
  redoes through it and leaves the rest to redo: the recorded Actions are played as they were,
  so a run keeps the routes it had and no step waits on the route solver. Removing a step
  skips it: the slot switches to `Replay`, the popover stays open on the steps that are left,
  and each is then checked against the position without the skipped Action, as any Replay
  step is. The Redo list has no `Clear`.
- **Undo popover:** when no local selection is open and more than one committed Action is
  undoable, holding `Undo` (long press), right-clicking it, or pressing `ArrowDown` opens an
  `Undo actions` popover listing up to 10 recent undoable Actions newest-first (following the
  session's Undo authorization rules). Hovering or focusing a row highlights every Action
  through it and previews the count; choosing a row undoes through that Action in one request
  and closes the popover without affecting ordinary single-click Undo. When listed Actions
  span multiple players (hotseat, Exploration, or Admin), each row shows that player's colour
  dot and name; the Redo and Replay lists name each step's player the same way (`StepActor`)
  when their steps span several. For symmetry, `Replay` also opens on long press (staying open on release),
  right-click, or `ArrowDown` in addition to a normal click; outside press, `Escape`, or
  activating the anchor again while open closes either popover without undoing.

### Coexistence and precedence

Undo and Restart turn never move when Redo becomes available. After a restart, Redo
walks the turn forward one Action per press; diverging after a restart (or multiple
Undos) switches the slot to `Replay` until linear Redo returns (on Undo of the
diverging Action) or the queue completes, is cleared, or is invalidated. An instructed
turn that was undone offers no Redo or Replay: its notice's Resume link plays it again.
A stock menu or other manual selection does not disable Redo or Replay; a press clears
it as any Action of the player's does.

### Shared visual state

`undoableTargets`, `redoableAction`, `redoPlan`, and `replayPlan` come from the shared Game
Session, whose contract and rules are in
`libs/frontend-components/docs/ui-interaction-visual-contract.md` and
`docs/user-interactions.md`. Whether the Redo or Replay list is open is the session's
`replayListShown`, because the session is what knows when a list ends, when one turns into
the other, and when History View opens. The header holds no Undo, Redo, or Replay state of
its own beyond the Undo popover's open state (`undoOpen`).

### Render ownership

`TableHeader` owns the header buttons and their hold/click triggers; `UndoPopover` and
`ReplayPopover` own their respective panels (rendered outside `<header>`, matching
`RestartTurnConfirm`). `UndoPopover` is the shared `UndoList` of
`@tabletop/frontend-components` with the 18xx row and wording, coloured like
`RestartTurnConfirm` through `headerPopoverTheme.css`; `ReplayPopover` is styled through
`actionListPopover.css`. Only the
header offers them: Undo buttons inside action panels have no Undo popover, Redo, or Replay
beside them. Per ADR 0004, no host-bridge changes are required, and each 18xx title adopts
these changes when its UI Artifact is republished.

### Verification scenarios

Checked by hand: selling a share, undoing and redoing it, with Undo keeping its place while
disabled; multi-action Undo followed by a different Action; the repurposed `Replay` button and
popover (click, long press, right-click, and `ArrowDown`), prefix replay through a chosen
step, blocked/disabled states, clear; the Redo list (long press on `Redo`, skipping a step,
and redoing through a step); the `Undo actions` popover (long press, right-click,
`ArrowDown`, `Escape`, outside press, closing on second click/Enter without undoing,
local-selection gating, multi-player actor dot and name, and multi-action undo); the
header's width with both buttons, and Redo/Replay with Restart turn showing on a phone-width
header.

## Restart turn

### Visual intents

- **Offer:** `Restart turn` sits after Undo and Redo in the turn header, as an icon alone on
  narrow screens. It appears only when it would undo more than Undo does.
- **Confirm:** every press opens a panel below the button naming the turn and how many
  of the player's actions it undoes. Nothing is undone until the panel is confirmed.

### Coexistence and precedence

Undo keeps its own order, manual selection first. Restart turn ignores that order: a
confirmed restart undoes committed history, and publishing the result clears any
manual selection. The button is absent in History View, when another player acted in
the turn, and for an operating turn resumed after an interrupting stock round.

### Shared visual state

The turn comes from Action history and the session's Undo reach, so it follows Undo,
reload and new Actions. Only the panel's open state is local to the header.

### Render ownership

`TableHeader` owns the button. `RestartTurnConfirm` owns the panel and renders outside
the header element, so the header's turn-attention colors do not reach it.

### Verification scenarios

`turnRestart.spec.ts` covers operating and stock turns, consecutive companies, a turn
finished before an automatic company, interrupted turns, and other players' actions.

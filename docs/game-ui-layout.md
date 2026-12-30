# Game UI Layout

How a Game Client lays out its table. Some of the table is the same in every title, so players moving between them find the same controls in the same places; the rest is designed for the game.

**Shared by every title:**

- the `DefaultTableLayout` frame, with [paged columns](#columns-on-a-phone) on phones;
- the history controls, and the players, history and chat tabs;
- the [turn header](#game-column) at the top of the game column: whose turn it is, and the reversal controls.

**Designed for each game:** everything under the turn header, the [player panels](#player-panels), whether there is an [end column](#end-column) and what it holds, and the whole visual style. Work from what this game asks its players to see and decide.

## Regions

`DefaultTableLayout` splits the table into a left **sidebar** (`sideContent`) and a right **game column** (`gameContent`).

The sidebar and any [end column](#end-column) are 320px wide unless the title passes `sideWidth`, which applies above phone width; phones take `phoneColumns.sideWidth`.

### Sidebar

Top to bottom:

1. History controls (`HistoryControls`).
2. Tabs for the [player panels](#player-panels), the [history panel](#history-panel), and chat (`DefaultTabs`).

`DefaultSideContent` renders both from `playersPanel`, `history`, and `chat` snippets. Compose `HistoryControls` and `DefaultTabs` directly when the title restyles them or inserts a strip between them. On small screens `DefaultTableLayout` renders the history controls above the table instead (`mobileControlsContent`), so the sidebar copy stays inside `max-sm:hidden`, as `DefaultSideContent` does.

The first of the history controls brings the history on screen from anywhere: it opens the history's tab, unfolds the side, leaves full screen and, on a phone, scrolls to the column. `DefaultTabs` tells the table where the history is, and `TabWorkspace` does from its `historyTabs`; a title with tabs of its own calls `findHistoryPanel()?.placeAt(...)`, as `games/oath-ui` does (`OathTabs.svelte`), or the control is left out. A folded side's rail has a history button of its own, so the vertical controls leave it out too.

A title may let the sidebar fold on wide screens by passing `foldedSideContent` (and binding `sideFolded`). `DefaultTableLayout` then draws a pull tab on the sidebar's edge, narrows the sidebar to a 48px rail showing the folded content, and hosts the table's toaster itself, outside the folded sidebar; phones never fold. Keep the history controls in the rail (`HistoryControls` with `orientation="vertical"`) followed by one icon per tab that opens the sidebar at that tab (bind `DefaultTabs`' `selectedTab`). While folded the sidebar stays mounted, so the open tab and the player and history panels survive, but chat is closed: new messages toast and count as unread until the sidebar opens again. The tab takes its colours from `--side-fold-tab-color`, `--side-fold-tab-bg` and `--side-fold-tab-hover-bg`. `games/napoleons-triumph-ui` (`SideRail.svelte`) is the reference.

### Game column

The turn header comes first in every title. The action area over a scaled board is the common arrangement below it, and suits a game played on one board; a game whose play is spread over several things may arrange them otherwise, as `games/pax-pamir-ui` scrolls its action area, tableaus and map together under the header. Whatever the arrangement, a player who must act sees the prompt without hunting for it.

Top to bottom, in the common arrangement:

1. **Turn header**: one row.
    - Left end: whose turn it is. `Your turn` for the acting player; otherwise the active player's name in possessive form, `[Player name]'s turn` (`PlayerName` with `possessive`). It reads `History` in History View and `End of game` once the game has a result.
    - Right end: the **Undo** button, **Redo** directly after it, and, in games whose turns span several Actions, **Restart turn** just before them, where its coming and going moves neither. [User interaction patterns](user-interactions.md#undo) defines which controls a game needs and how they behave.
2. **Action area** (see [action area views](#action-area-views)): exactly one of
    - the action panel, holding prompts and controls for the decision the player is making now;
    - the waiting view, for players who are not acting;
    - the history description, in History View;
    - the game-end summary once the game has a result.
3. **Board**: the main play area, scaled into the remaining height by `ScalingWrapper` (see [board scaling](#board-scaling)).

Wrap the turn header and action area in a `shrink-0` container and the board in a `flex: 1; overflow: hidden` container, so the board scales to the height left over instead of making the page scroll. The [viewport layout contract](viewport-layout-contract.md) owns the overall height budget.

### End column

A title may add a third column after the game column (`endContent`, shown while `showEndSidebar`), for something players consult throughout that would crowd the board: `games/great-zimbabwe-ui` puts its cards there and `games/pax-pamir-ui` its market. Whether it is laid out depends on the width, so design all three cases:

- **Wide screens** show it beside the game column. Those two titles do from 1280px.
- **Between a phone and that width** there is no room for it, so the same content opens as a dialog.
- **Phones** always lay it out, one swipe past the game column. A phone has no width to lose to it, so a title can also use an end column on phones alone, as the 18xx table does for the Right pane `TabWorkspace` mounts there through `endPane`.

When a decision needs the column, its control in the game column brings the column into view, or opens the dialog where there is none, and the table returns to the game column when the player's next step is there. Both titles do this through one session member that the table sets while the column is laid out (`cardsColumn`, `marketColumn`).

## Action area views

The action area is the most-read space on the table, so every player sees useful content there, not only the acting player.

### Waiting view

A player who is not acting gets no controls here, and the space shows what is going on in the game instead. Choose content that tells them what they would otherwise hunt for:

- what is being waited for: which player, and the decision they are making;
- the live state of a step in progress that involves several players;
- what the previous player just did.

A bare "Waiting for…" line is the minimum. Give the space the same care as the action panel.

### History description

In History View the action area explains the state on screen: what happened to produce it. As the player steps backward and forward, it describes the History Step that led to the displayed state: the User Action and the consequences its System Actions produced. `gameSession.actions` and `gameSession.currentAction` follow the displayed state, so read them, not the live game's history. Build the text, and the waiting view's account of the previous player's action, from each Action's input and `metadata` alone; `undoPatch` and `forwardPatch` belong to the engine and are never a source of history. When a description needs a fact the Action does not carry, such as a value from before the Action, have the handler record it in `metadata` (see [Actions](DESIGN.md#actions)). The history panel's descriptions can usually be shared here.

## Acting on the board

Players act where the thing is. When an action targets a piece, space, city, or other physical element of the board, make that element itself the target: highlight the valid choices on the board and let the player click the one they want. The action panel carries the prompt ("Choose a city") and choices that have no place on the board; it does not list the board's elements for selection.

When a board selection needs a follow-up choice as part of a [staged selection](user-interactions.md), such as how many or which kind, offer it where it suits the situation. A popup anchored beside the selected element keeps the player's eyes and pointer where they are, and suits a quick choice about that element. The action panel suits a choice made while the board is still in use, since a popup would cover spaces the player may want instead: in `games/great-zimbabwe-ui` a tile in hand can still be moved or turned, so its price and confirmation are in the panel. In `games/sol-ui`, choosing a mothership opens a picker beside it for how many sundivers to launch (`MovementPicker.svelte`). The shared `Floater` from `@tabletop/frontend-components` positions such popups against a reference element placed at the selection. The popup's choice is one more stage, so Undo steps back through it like any other.

## Board scaling

### Full screen

Set `expandable` on the `ScalingWrapper` that holds the primary board or map. Full screen exists so players see more of the board at a larger size; the `F` key and the expand control toggle it, and `allowFullscreenShortcut` can gate the key. On touch screens a double tap on the board toggles it too, unless the tap lands on something the player can press: a button, link or form control, an element with a control role such as `role="button"` that is not disabled or `aria-disabled`, or one whose computed cursor is `pointer`. Mark every tappable board element one of those ways, or a quick double tap on it will also enter or leave full screen.

Full screen is a modal dialog, so everything outside the wrapper sits behind it and cannot be clicked. Leaving the action panel out is a fine default. To keep play going in full screen, bind `expanded` and hand the wrapper the game's own panels while it is true:

```svelte
<ScalingWrapper bind:expanded controls="bottom-left" expandable>
    <Board />
    {#snippet toolbar()}{#if expanded}<TurnHeader />{/if}{/snippet}
    {#snippet below()}{#if expanded && !sideways.current}<ActionPanel />{/if}{/snippet}
    {#snippet beside()}{#if expanded && sideways.current}<ActionPanel />{/if}{/snippet}
</ScalingWrapper>
```

`toolbar` lies above the board and `below` under it, across the whole width; `beside` lies at its right, for a phone held sideways. Each takes the room its content needs and the board fits what is left, in full screen and on the page alike, so a panel can stand beside the board on the page the same way (`games/amazons-ui`).

`--full-screen-background` and `--full-screen-padding` set what shows round the board and a panel beside it: by default a dark veil over the page and an 8px margin. A table that is a picture laid to match the board, which no background can follow, is an element of the game's own in `toolbar` instead, drawn while `expanded` is true (`games/amazons-ui`).

Never read the wrapper's dialog, its class names or its buttons from a game, to find out whether it is full screen or to restyle it. Older titles do, with a `watchExpansion` attachment and a `.fullscreen-backdrop`; replace those when next working on the title. When a wanted look or place has no setting, add one to the wrapper.

### Controls over the board

The zoom and full-screen controls lie over a corner of the board. Where the board fills its frame and every part of it matters, such as a square grid on a phone, set `controlsYieldToTouch`: the controls disappear while a finger or a pressed mouse button is on the board and return when it lifts. `games/great-zimbabwe-ui` does this. `controls="none"` leaves them out, for a table with its own; it may change while the board is up, as in `games/mexica-ui`, which shows them only on a wide table.

Dress the controls as the rest of the table with custom properties set on any element round the wrapper: `--zoom-controls-background`, `-border`, `-radius`, `-shadow`, `-padding`, `-color` for the icons, `-off-color` for one that has nothing left to do, `-direction` (`row`, or `column` where the board leaves room beside it and none below), and `-margin` for their distance from the edges of the board's corner (`games/mexica-ui` keeps them clear of its panels with it).

### Focus views

`ScalingWrapper` can zoom to a region: bind the wrapper and call `focusRect(rect, { animate, maxScale, padding, align })`, and `fitToContent()` to return to the whole board. A focused region is centred; `align: 'top'` puts its top edge at the top of the view instead, below `insetTop`, so a short region printed along the board's top, such as a one-row stock market, doesn't open with blank space above it. Offer focus controls sparingly. They earn their place when the map is too big to read at a fitted scale, or when the game has distinct areas players repeatedly inspect. Render the controls in the `overlay` snippet so they stay over the board in full screen too; `games/oath-ui` does this with its focus chooser over named board areas. When controls overlay the board's top edge, set `insetTop` so fitting and focusing keep content clear of them.

### Reading the scale

`viewScale()` on the bound wrapper is reactive state. Read it in a `$derived` or the template to size markings that must stay readable at any zoom, as `games/napoleons-triumph-ui` does for its flags and attack markers.

## Small screens

A large share of players play on phones with very small screens. Treat every region as a phone design too, and check each change at a phone-sized viewport before calling it done. The right answer differs by title, so this section names where the work lands rather than a recipe.

### Columns on a phone

Below the `sm` breakpoint, `DefaultTableLayout` moves the history controls above the table, lays the sidebar, game column and any end column side by side wider than the screen, and opens on the game column, as it does again each time the window narrows to phone width, such as a phone turned back upright; players swipe sideways to reach the others.

**Set `phoneColumns.paged` in every new title**, and in an older one when its layout is reworked; the component leaves it off by default. Each column is then a page the table snaps to: one swipe moves one column, from a side column to the game column and never past it. CSS snapping pages native swipes; swipes the board or an inner scroller carries on to the table go through `pageSideways` (`utils/sidewaysPages.ts`), which turns them at most one page and glides onto it.

The other `phoneColumns` options size the pages:

- `sidePeekVw`: how much of each side column shows at the edge of the game column, taken from the game column's width once per side column (10vw by default). Titles with paged columns use 0 to 5: a sliver hints at the column beyond, and with an end column it is paid twice.
- `sideWidth`: the side columns' width in place of 320px. Around `90dvw` makes each one nearly a full page.

The game column rests centred between a sidebar and an end column, against the end of the row beside a sidebar alone, or at the start beside an end column alone. Check swipes in both directions from every column, starting on the board and on anything in the table that itself scrolls sideways.

### Header and action area

The **turn header** and **action area** need the most attention. Over a scaled board, every pixel of height they take comes out of the board. Compact the header on small screens: less height, smaller text, and an icon where a label will not fit, as `games/great-zimbabwe-ui` does for Restart turn. Keep the action area to the decision at hand: short prompts, button rows that wrap, targets large enough to tap, and secondary detail collapsed or moved elsewhere. Size these regions to fit the column width so they never force sideways scrolling inside the game column.

Touch screens have no hover. Anything revealed on hover, such as previews or highlights, also needs a tap path, as `games/marracash-ui` does with `usesTouch`. On the board, full screen matters most on phones; when fitting the whole board would make its targets too small to tap, `coverBelowScale` rests it at a cover fit that fills the view and pans to the rest.

Phones are also the tightest memory and paint budget. Draw the board by the [phone rendering](phone-rendering.md) rules and measure it in WebKit at 3x.

## Player panels

The players tab shows one panel per player (`PlayersPanel` rendering a `PlayerState` per player). Its baseline is a card: a header filled with the player's color holding their name, then the information players check about that seat.

Treat the panel as the game's signature: it is the strongest place to make a title look custom and unique. Design it as an object from the game's world, drawing on its theme, era, and artwork:

- `games/bus-ui`: each panel is a bus.
- `games/indonesia-ui`: panels read like period company financials.
- `games/lowenherz-ui`: panels hang under medieval flags.
- `games/sol-ui`: a layout built around that game's own resources and structure.

Pick a motif that fits the new title instead of reusing one of these. The motif serves clarity: every panel shows the player's name and color prominently, and the facts players consult most often read at a glance. Take player colors from the session's color helpers (`gameSession.colors`) so preferred colors and color-blind presentation carry through the themed design.

## History panel

The history tab tells the story of the game. At minimum it describes every action a player took, plus every System Action that carries information a player would want, built from input and `metadata` as the [history description](#history-description) is. Treat that as the floor: a good history is shaped so a reader can follow the game.

Show the game's own pieces rather than prose: cards, tiles, goods icons with counts, and logos, with words only where no picture exists. Write in the past tense, and put an outcome with what caused it, such as a milestone inside the entry of the player who earned it. Three tools shape the list:

- **Skip** actions that tell the reader nothing on their own, such as bookkeeping System Actions or end-of-turn markers (`games/marracash-ui` omits its end-turn action).
- **Group** actions that form one event into a single entry that grows as its actions arrive and completes when the event does.
    - An event several players contribute to, such as a simultaneous auction, is one entry that gains a line per contribution, showing only what the game has revealed so far, and closes with a compact summary of the outcome (`games/fresh-fish-ui` `AuctionResults.svelte`).
    - A turn made of many small steps, such as moving one piece, then another, then trading a resource, is one entry for the player's turn that builds up as they act and completes when the turn ends (`games/indonesia-ui` groups an operating company's turn this way).
- **Interstitials** divide the list at round, phase, or era boundaries in games that have them, so a player scrolling the history knows where they are. Derive them from the round or phase series in Game State (`games/indonesia-ui` places era and phase markers from `phaseManager.series`; `games/kaivai-ui` does the same for rounds).

Write grouping as a pure function from the action list to entries in its own module, as `actionAggregator.ts` does in `games/bus-ui` and `games/indonesia-ui`, so it can be tested apart from rendering.

### Opening an entry

Choosing an entry leaves the table at the present; the history controls are for stepping through the game. It can do two optional things. Offer each only on the entries where it helps the reader; the right set depends on the game.

- **Show the moment** in a dialog: a still board as it stood at that entry, with the pieces it added or used highlighted and the rest dimmed. It suits entries that changed the board. `games/great-zimbabwe-ui` and `games/ur-1830-bc-ui` do this (`HistoryMapDialog.svelte`). Outline a piece or region whole, not square by square.
- **Replay** animates the entry's actions on the board and returns the player to where they were (`gameSession.history.replayRange`). Reserve it for actions that do something visible on the board, such as a piece moving across it; an action that changes only numbers or choices has nothing to replay.

A grouped entry replays its whole span, from its first action to its last (`games/bus-ui` carries `lastActionIndex` for this).

Many older titles jump the table to the entry instead (`gameSession.history.goToActionIndex`); change that when their history is next reworked.

## Learning from other titles

Every game has its own needs and should look like itself, so no title is a template. Study several for how each answered its own game's problem, then answer this game's; its arrangement and look come from its own play and theme. These three differ from one another on purpose:

- `games/great-zimbabwe-ui`: **a game played on the map.** The board gets the room. Choosing a tool marks the squares it can use, and a tile is laid and adjusted on the map before it is confirmed.
- `games/food-chain-magnate-ui`: **a long turn of many steps, run from cards.** A step rail and one panel per step carry the turn, each prompt sits with its controls, and a rival's company opens in place.
- `games/pax-pamir-ui`: **cards and map of equal weight.** The game column scrolls through both, the tableaus stay in one line in the order spies travel, and a press on a card opens all that can be done with it now, each with its price or the reason it cannot be done.

A title named elsewhere in this document shows the one technique it is named for. Many older titles' headers predate the [reversal controls](user-interactions.md#undo) a new game needs and draw Undo alone.

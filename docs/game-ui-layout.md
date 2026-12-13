# Game UI Layout

The default table layout for a Game Client. Start every new game UI from it. A title may rearrange a region when its play demands it, such as a second board, an always-visible market strip, or a different small-screen arrangement. Keep each region's role recognizable so players moving between titles find the same controls in the same places.

## Regions

`DefaultTableLayout` splits the table into a left **sidebar** (`sideContent`) and a right **game column** (`gameContent`).

A title may add an **end column** after the game column (`endContent`, shown while `showEndSidebar`), the same width as the sidebar. Both are 320px wide unless the title passes `sideWidth`, which applies above phone width; phones take `phoneColumns.sideWidth`. The 18xx table uses it on phones for a Right pane that `TabWorkspace` mounts there through `endPane`.

### Sidebar

Top to bottom:

1. History controls (`HistoryControls`).
2. Tabs for the [player panels](#player-panels), the [history panel](#history-panel), and chat (`DefaultTabs`).

`DefaultSideContent` renders both from `playersPanel`, `history`, and `chat` snippets. Compose `HistoryControls` and `DefaultTabs` directly when the title restyles them or inserts a strip between them. On small screens `DefaultTableLayout` renders the history controls above the table instead (`mobileControlsContent`), so the sidebar copy stays inside `max-sm:hidden`, as `DefaultSideContent` does.

A title may let the sidebar fold on wide screens by passing `foldedSideContent` (and binding `sideFolded`). `DefaultTableLayout` then draws a pull tab on the sidebar's edge, narrows the sidebar to a 48px rail showing the folded content, and hosts the table's toaster itself, outside the folded sidebar; phones never fold. Keep the history controls in the rail (`HistoryControls` with `orientation="vertical"`) followed by one icon per tab that opens the sidebar at that tab (bind `DefaultTabs`' `selectedTab`). While folded the sidebar stays mounted, so the open tab and the player and history panels survive, but chat is closed: new messages toast and count as unread until the sidebar opens again. The tab takes its colours from `--side-fold-tab-color`, `--side-fold-tab-bg` and `--side-fold-tab-hover-bg`. `games/napoleons-triumph-ui` (`SideRail.svelte`) is the reference.

### Game column

Top to bottom:

1. **Turn header**: one row.
    - Left end: whose turn it is. `Your turn` for the acting player; otherwise the active player's name in possessive form, `[Player name]'s turn` (`PlayerName` with `possessive`). It reads `History` in History View and `End of game` once the game has a result.
    - Right end: the **Undo** button, **Redo** directly after it in titles that have adopted it, and **Restart turn** in titles that offer it. Their behavior is defined in [user interaction patterns](user-interactions.md#undo).
2. **Action area** (see [action area views](#action-area-views)): exactly one of
    - the action panel, holding prompts and controls for the decision the player is making now;
    - the waiting view, for players who are not acting;
    - the history description, in History View;
    - the game-end summary once the game has a result.
3. **Board**: the main play area, scaled into the remaining height by `ScalingWrapper` (see [board scaling](#board-scaling)).

Wrap the turn header and action area in a `shrink-0` container and the board in a `flex: 1; overflow: hidden` container, so the board scales to the height left over instead of making the page scroll. The [viewport layout contract](viewport-layout-contract.md) owns the overall height budget.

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

When a board selection needs a follow-up choice as part of a [staged selection](user-interactions.md), such as how many or which kind, offer it in a popup anchored beside the selected element, so the player's eyes and pointer stay where they are rather than travelling back up to the action panel. In `games/sol-ui`, choosing a mothership opens a picker beside it for how many sundivers to launch (`MovementPicker.svelte`). The shared `Floater` from `@tabletop/frontend-components` positions such popups against a reference element placed at the selection. The popup's choice is one more stage, so Undo steps back through it like any other.

## Board scaling

### Full screen

Set `expandable` on the `ScalingWrapper` that holds the primary board or map. Full screen exists so players see more of the board at a larger size; the `F` key and the expand control toggle it, and `allowFullscreenShortcut` can gate the key. On touch screens a double tap on the board toggles it too, unless the tap lands on something the player can press: a button, link or form control, an element with a control role such as `role="button"` that is not disabled or `aria-disabled`, or one whose computed cursor is `pointer`. Mark every tappable board element one of those ways, or a quick double tap on it will also enter or leave full screen.

Full screen is a modal dialog, so everything outside the wrapper sits behind it and cannot be clicked. Leaving the action panel out is a fine default. To keep play going in full screen, render the action area inside the wrapper's `toolbar` snippet only while the dialog is modal, as `games/magna-grecia-ui/src/lib/components/GameTable.svelte` does with its `watchExpansion` attachment.

### Controls over the board

The zoom and full-screen controls lie over a corner of the board. Where the board fills its frame and every part of it matters, such as a square grid on a phone, set `controlsYieldToTouch`: the controls disappear while a finger or a pressed mouse button is on the board and return when it lifts. `games/great-zimbabwe-ui` does this.

### Focus views

`ScalingWrapper` can zoom to a region: bind the wrapper and call `focusRect(rect, { animate, maxScale, padding, align })`, and `fitToContent()` to return to the whole board. A focused region is centred; `align: 'top'` puts its top edge at the top of the view instead, below `insetTop`, so a short region printed along the board's top, such as a one-row stock market, doesn't open with blank space above it. Offer focus controls sparingly. They earn their place when the map is too big to read at a fitted scale, or when the game has distinct areas players repeatedly inspect. Render the controls in the `overlay` snippet so they stay over the board in full screen too; `games/oath-ui` does this with its focus chooser over named board areas. When controls overlay the board's top edge, set `insetTop` so fitting and focusing keep content clear of them.

### Reading the scale

`viewScale()` on the bound wrapper is reactive state. Read it in a `$derived` or the template to size markings that must stay readable at any zoom, as `games/napoleons-triumph-ui` does for its flags and attack markers.

## Small screens

A large share of players play on phones with very small screens. Treat every region as a phone design too, and check each change at a phone-sized viewport before calling it done. The right answer differs by title, so this section names where the work lands rather than a recipe.

Below the `sm` breakpoint, `DefaultTableLayout` moves the history controls above the table, lays the sidebar, game column and any end column side by side wider than the screen, and opens scrolled to the game column; players swipe sideways to reach the side columns. The `phoneColumns` option tunes this (the 18xx table sets all of it). Each side column leaves the game column `sidePeekVw` less of the screen (10vw by default; 18xx uses 5vw), so the side columns peek in at its edges. Side columns are 320px wide unless `sideWidth` gives another CSS width (18xx uses 90dvw). The table opens with the game column centred between a sidebar and an end column, against the end of the row beside a sidebar alone, or at the start beside an end column alone. With `paged` each column is a page: one swipe moves one column, from a side column to the game column and never past it. CSS snapping pages native swipes; swipes the board or an inner scroller carries on to the table go through `pageSideways` (`utils/sidewaysPages.ts`), which turns them at most one page and glides onto it.

The **turn header** and **action area** need the most attention. Both sit in the `shrink-0` container, so every pixel of height they take comes out of the board. Compact the header on small screens (`games/magna-grecia-ui` shrinks its height and text under `max-sm:`). Keep the action area to the decision at hand: short prompts, button rows that wrap, targets large enough to tap, and secondary detail collapsed or moved elsewhere. Size these regions to fit the column width so they never force sideways scrolling inside the game column.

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

The history tab tells the story of the game. At minimum it describes every action a player took, plus every System Action that carries information a player would want, built from input and `metadata` as the [history description](#history-description) is. Treat that as the floor: a good history is shaped so a reader can follow the game, which takes three tools.

- **Skip** actions that tell the reader nothing on their own, such as bookkeeping System Actions or end-of-turn markers (`games/marracash-ui` omits its end-turn action).
- **Group** actions that form one event into a single entry that grows as its actions arrive and completes when the event does.
    - An event several players contribute to, such as a simultaneous auction, is one entry that gains a line per contribution, showing only what the game has revealed so far, and closes with a compact summary of the outcome (`games/fresh-fish-ui` `AuctionResults.svelte`).
    - A turn made of many small steps, such as moving one piece, then another, then trading a resource, is one entry for the player's turn that builds up as they act and completes when the turn ends (`games/indonesia-ui` groups an operating company's turn this way).
- **Interstitials** divide the list at round, phase, or era boundaries in games that have them, so a player scrolling the history knows where they are. Derive them from the round or phase series in Game State (`games/indonesia-ui` places era and phase markers from `phaseManager.series`; `games/kaivai-ui` does the same for rounds).

Write grouping as a pure function from the action list to entries in its own module, as `actionAggregator.ts` does in `games/bus-ui` and `games/indonesia-ui`, so it can be tested apart from rendering.

### Jump and replay

Clicking an entry can do two optional things. Offer each only on the entries where it helps the reader; the right set depends on the game.

- **Jump** enters History View at that entry (`gameSession.history.goToActionIndex`). It earns its place on coarse landmarks such as a player's turn or a round, where seeing the table as it stood is useful. Jumping to each small step within a turn rarely is.
- **Replay** animates the entry's actions on the board and returns the player to where they were (`gameSession.history.replayRange`). Reserve it for actions that do something visible on the board, such as a piece moving across it; an action that changes only numbers or choices has nothing to replay.

A grouped entry replays its whole span, from its first action to its last (`games/bus-ui` carries `lastActionIndex` for this).

## Exemplars

`games/magna-grecia-ui` and `games/indonesia-ui` follow this layout, including a `Header.svelte` turn header with the contextual Undo. Layouts across older titles vary, and several render a separate Back button that predates the [Undo contract](user-interactions.md#undo); model new work on the exemplars.

<script lang="ts">
    import { untrack } from 'svelte'
    import type { Attachment } from 'svelte/attachments'
    import {
        CustomFont,
        DefaultTableLayout,
        DefaultTabs,
        GameChat,
        HistoryControls,
        ScalingWrapper,
        visualClientRect,
        type GameSession
    } from '@tabletop/frontend-components'
    import { assert } from '@tabletop/common'
    import type { HydratedWabashGameState, WabashGameState } from '@tabletop/wabash-cannonball'
    import { WabashGameSession } from '$lib/model/session.svelte'
    import { setGameSession } from '$lib/model/sessionContext.svelte'
    import ActionArea from './ActionArea.svelte'
    import Board from './Board.svelte'
    import Header from './Header.svelte'
    import History from './History.svelte'
    import PlayersPanel from './PlayersPanel.svelte'
    import PaneHeading from './PaneHeading.svelte'
    import RailroadsPanel from './RailroadsPanel.svelte'
    import TracksStrip from './TracksStrip.svelte'
    import { FontFaces } from '$lib/fonts/fonts.js'
    import tableHatch from '$lib/images/table-hatch.webp'
    import { railroadsPane, wideTable } from '$lib/utils/tableLayout.svelte.js'
    import { BOARD_WIDTH } from '$lib/utils/boardGeometry.js'
    import {
        BOARD_VIEW,
        PickZoom,
        pickFocus,
        picksInView,
        groundReach,
        restingShown,
        type BoardRect,
        type ViewSize
    } from '$lib/utils/pickFocus.js'

    let { gameSession }: { gameSession: GameSession<WabashGameState, HydratedWabashGameState> } =
        $props()
    const session = untrack(() => {
        assert(gameSession instanceof WabashGameSession, 'Wabash Cannonball needs its own session')
        return gameSession
    })
    setGameSession(session)

    // The engraved cross-hatch's tile, in CSS pixels (scripts/generate-textures.mjs draws it).
    const TABLE_HATCH_TILE = 10

    // The zoom and full-screen controls sit in a strip above the map, clear of its drawing.
    const CONTROLS_INSET = BOARD_VIEW.insetTop

    let wrapper = $state<ScalingWrapper>()

    // The wrapper's whole view, the zoom strip included, as its overlay measures it; it follows a
    // resize and full screen. The ground is drawn only as far as that view can reach.
    let frameWidth = $state(0)
    let frameHeight = $state(0)
    const reach = $derived(
        frameWidth > 0 && frameHeight > 0
            ? groundReach({ width: frameWidth, height: frameHeight })
            : undefined
    )

    // The part of the frame the map shows, under the zoom strip.
    function viewOf(frame: HTMLElement): ViewSize {
        return { width: frame.clientWidth, height: frame.clientHeight - CONTROLS_INSET }
    }

    // The part of the board the frame shows now, in map units, read from where the map is drawn.
    function shownOf(frame: HTMLElement): BoardRect | undefined {
        // Measured as drawn: the board sits in the wrapper's CSS zoom, which older Safari leaves
        // out of getBoundingClientRect.
        const svg = frame.querySelector('svg.board')
        const board = svg ? visualClientRect(svg) : undefined
        if (!board || board.width === 0) {
            return undefined
        }
        const view = frame.getBoundingClientRect()
        const scale = board.width / BOARD_WIDTH
        return {
            x: (view.left - board.left) / scale,
            y: (view.top + CONTROLS_INSET - board.top) / scale,
            width: view.width / scale,
            height: (view.height - CONTROLS_INSET) / scale
        }
    }

    const pickZoom = new PickZoom()
    let restoreView: (() => void) | undefined

    // Whether the map rests where the wrapper lays it out: the whole map fitted, or a phone's
    // cover fit. It starts there, before the wrapper has measured its frame; a zoom to picks or a
    // pan or zoom by hand moves it off, and a return to the rest puts it back.
    let resting = true

    // Whether the view is the zoom to a step's picks, until it returns or is moved by hand. City
    // name tags stay hidden while it is.
    let zoomedToPicks = $state(false)

    let boardFrame = $state<HTMLElement>()

    function movedByHand() {
        resting = false
        zoomedToPicks = false
        pickZoom.moveByHand()
    }

    // How to return to the view as it is now: a view at rest rests again (the frame may have
    // changed size by then); any other view is put back as it was.
    function rememberView(view: ScalingWrapper): () => void {
        if (!resting) {
            return view.captureView()
        }
        return () => {
            view.fitToContent()
            resting = true
        }
    }

    // The map follows a step's picks (building track, developing a hex): it zooms to the first
    // ones, keeps later ones in view, stops following after a manual pan or zoom, and returns to
    // the view from before the first zoom when the step ends (pickFocus.ts has the rule).
    const followPicks: Attachment<HTMLElement> = (frame) => {
        const step = session.pickStep
        const picks = session.picks
        const view = wrapper
        if (!view) {
            return
        }
        untrack(() => {
            const move = pickZoom.follow({ step, picks })
            if (!move) {
                return
            }
            if (move.kind === 'restore') {
                restoreView?.()
                restoreView = undefined
                zoomedToPicks = false
                return
            }
            const size = viewOf(frame)
            // At rest the board shown follows from the frame's size, so a table that opens on a
            // step needs nothing the wrapper has yet to measure; off it, it is read from the map.
            const shown = resting ? restingShown(size) : shownOf(frame)
            if (!shown || size.width <= 0 || size.height <= 0) {
                return
            }
            if (move.kind === 'fit' && move.remember) {
                restoreView = rememberView(view)
            }
            if (move.kind === 'keep-in-view' && picksInView(move.picks, shown)) {
                return
            }
            const focus = pickFocus(move.picks, size, shown)
            if (focus) {
                view.focusRect(focus.rect, { maxScale: focus.maxScale, padding: 0 })
                resting = false
                zoomedToPicks = true
            }
        })
    }
</script>

{#each FontFaces as face (face.url)}
    <CustomFont
        fontFamily={face.family}
        url={face.url}
        format="woff2"
        fontWeight={face.weight}
        fontStyle={face.style}
    />
{/each}

<div
    class="wabash-table"
    data-testid="wabash-table"
    style:background-image="url({tableHatch})"
    style:background-size="{TABLE_HATCH_TILE}px {TABLE_HATCH_TILE}px"
>
    <!-- The railroads' own pane, where there is one, peeks in beside the game column like the
         sidebar; on a phone each peeks 5 vw, so the game column keeps 90 vw. -->
    <DefaultTableLayout showEndSidebar={railroadsPane.current} phoneColumns={{ sidePeekVw: 5 }}>
        {#snippet mobileControlsContent()}
            <HistoryControls
                enabledColor="text-[var(--wc-on-table)]"
                disabledColor="text-[var(--wc-disabled)]"
                borderClass="border-[var(--wc-gold)] border-b"
            />
        {/snippet}
        {#snippet sideContent()}
            <div class="max-sm:hidden">
                <HistoryControls
                    enabledColor="text-[var(--wc-on-table)]"
                    disabledColor="text-[var(--wc-disabled)]"
                    borderClass="rounded-[2px] border border-[var(--wc-gold)]"
                />
            </div>
            <DefaultTabs
                playersTitle="Players"
                activeTabClass="py-1 px-3 bg-[var(--wc-panel)] border border-[var(--wc-gold)] rounded-[2px] text-[var(--wc-ink)] font-semibold"
                inactiveTabClass="text-[var(--wc-on-table)] py-1 px-3 rounded-[2px] border border-transparent hover:border-[var(--wc-gold)] font-semibold"
            >
                {#snippet playersPanel()}
                    <PlayersPanel />
                {/snippet}
                {#snippet history()}
                    <History />
                {/snippet}
                {#snippet chat()}
                    <GameChat
                        timeColor="text-[var(--wc-muted)]"
                        messageTextColor="text-[var(--wc-ink)]"
                        composerTextColor="text-[var(--wc-ink)]"
                        messageHoverColor="hover:bg-[var(--wc-hover-tint)]"
                        bgColor="bg-[var(--wc-panel)]"
                        inputBgColor="bg-[var(--wc-panel)]"
                        inputBorderColor="border-[var(--wc-line)]"
                        borderColor="border-[var(--wc-line)]"
                    />
                {/snippet}
            </DefaultTabs>
        {/snippet}
        {#snippet endContent()}
            {#if wideTable.current}
                <RailroadsPanel pane />
            {:else}
                <!-- A phone's pane: the tracks at the top under their own heading, then the
                     railroads, in one column that scrolls when it is taller than the screen. -->
                <div class="phone-pane">
                    <PaneHeading title="Tracks" />
                    <div class="pane-tracks">
                        <TracksStrip layout="phone" />
                    </div>
                    <RailroadsPanel pane />
                </div>
            {/if}
        {/snippet}
        {#snippet gameContent()}
            <div class="table-column">
                <div class="shrink-0">
                    <Header />
                </div>
                <div class="play">
                    <div class="action-area">
                        <ActionArea />
                    </div>
                    <div class="board-frame" bind:this={boardFrame} {@attach followPicks}>
                        <ScalingWrapper
                            bind:this={wrapper}
                            justify="center"
                            controls="top-left"
                            insetTop={CONTROLS_INSET}
                            maxScale={BOARD_VIEW.maxScale}
                            maxFitScale={BOARD_VIEW.maxFitScale}
                            coverBelowScale={BOARD_VIEW.coverBelowScale}
                            renderAtViewScale
                            expandable
                            onManualViewChange={movedByHand}
                        >
                            <Board
                                tagsHidden={zoomedToPicks}
                                shown={() => (boardFrame ? shownOf(boardFrame) : undefined)}
                                {reach}
                            />
                            {#snippet overlay()}
                                <div
                                    class="frame-measure"
                                    aria-hidden="true"
                                    bind:clientWidth={frameWidth}
                                    bind:clientHeight={frameHeight}
                                ></div>
                            {/snippet}
                        </ScalingWrapper>
                        {#if wideTable.current}
                            <div class="map-panel" style:top="{CONTROLS_INSET + 6}px">
                                <TracksStrip layout="decisions" />
                            </div>
                            <div class="map-panel industry">
                                <TracksStrip layout="industry" />
                            </div>
                        {/if}
                    </div>
                    {#if !railroadsPane.current}
                        <div class="under">
                            <RailroadsPanel />
                        </div>
                    {/if}
                </div>
            </div>
        {/snippet}
    </DefaultTableLayout>
</div>

<style>
    /* The wrapper's view, measured; it shows nothing and takes no pointer. */
    .frame-measure {
        position: absolute;
        inset: 0;
        pointer-events: none;
    }

    /* Bank-note green under a fine engraved cross-hatch: a pre-rendered tile, set inline. */
    .wabash-table {
        background-color: var(--wc-table);
        color: var(--wc-ink);
        font-family: var(--wc-font-text);
    }

    /* The column's full width, in line with the map's frame, in a certificate frame. */
    .action-area {
        flex-shrink: 0;
        overflow: hidden;
        margin: 0 8px;
        border: 1px solid var(--wc-rule);
        border-radius: 2px;
        background: var(--wc-panel);
        box-shadow: var(--wc-certificate);
    }

    .table-column {
        display: flex;
        flex-direction: column;
        height: 100%;
        min-height: 0;
    }

    .play {
        display: flex;
        flex: 1;
        flex-direction: column;
        min-width: 0;
        min-height: 0;
        overflow-y: auto;
        padding: 6px 0;
    }

    /* The map's frame: a plain clipped area with rounded corners on the table, no line round it;
       the map's ground fills it to its edges. */
    .board-frame {
        position: relative;
        flex: 1;
        min-height: calc(40dvh + 24px);
        margin: 8px 8px 0;
        overflow: hidden;
        border-radius: 8px;
        background: var(--wc-board-frame);
    }

    /* The track panels over the frame's left margin: HTML over the frame, like the zoom strip,
       never part of the map. They take no taps or gestures, so the map under them still does. */
    .map-panel {
        position: absolute;
        left: 6px;
        z-index: 1;
        pointer-events: none;
    }

    .map-panel.industry {
        bottom: 6px;
    }

    .under {
        flex-shrink: 0;
        margin: 8px 8px 0;
    }

    /* A phone's pane at the end of the row: one column that scrolls, the tracks block with room
       round it for its certificate frame, like the cards under it. */
    .phone-pane {
        flex: 1 1 auto;
        min-height: 0;
        overflow-y: auto;
    }

    .pane-tracks {
        padding: 6px;
    }

    @media (max-width: 639px) {
        .action-area {
            margin: 0 6px;
        }

        /* A fixed height, so the map keeps its fit and any reveal when the panel above changes.
           The map is the last thing in the column: at most 40% of the screen plus 25 px, the
           74 px the tracks block and its gap took under it before they moved to the pane at the
           end, and the 29 px the smaller certificate saves in the auction box. Below that, as far
           as the screen's bottom allows under the tallest action box, never shorter than 40% of
           the screen plus 25 px (a 667 px phone). That is the game column's height as the table
           layout sets it on a phone (the screen less the site's bars, the 44 px history bar, the
           table's top padding and its 8 px bottom padding), less what this column puts round the
           frame: the 36 px turn line, the play area's 6 px padding above and below, the action
           box at its tallest and the frame's 6 px top margin. The tallest box is an opening
           auction of six seats: its band carries the Up next row and its chips take two rows,
           181.5 px with a bid or without (the band shows the high bidder's circle, not the
           name). A later auction's is 143.5, a Decision's 168, Capitalization's 180 with five
           shares and Expansion's 180 with five railroads (each the most it shows, three to a
           row), and the waiting view's 168 at its tallest, its lines scrolling inside it. The
           game end panel is taller and exempt: there the play area may scroll. The figure is a
           constant, so the frame never follows the box. */
        .board-frame {
            flex: none;
            height: clamp(
                calc(40dvh + 25px),
                calc(
                    100dvh - var(--app-shell-height) - 44px - var(--table-top-padding) - 8px -
                        36px - 12px - 181.5px - 6px
                ),
                calc(40dvh + 128px)
            );
            min-height: 0;
            margin: 6px 6px 0;
        }
    }
</style>

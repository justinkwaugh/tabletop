<script lang="ts">
    import { untrack } from 'svelte'
    import type { Attachment } from 'svelte/attachments'
    import {
        DefaultTableLayout,
        DefaultTabs,
        GameChat,
        HistoryControls,
        ScalingWrapper,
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
    import RailroadsPanel from './RailroadsPanel.svelte'
    import TracksStrip from './TracksStrip.svelte'
    import { wideTable } from '$lib/utils/tableLayout.svelte.js'
    import { BOARD_WIDTH } from '$lib/utils/boardGeometry.js'
    import {
        BOARD_VIEW,
        PickZoom,
        pickFocus,
        picksInView,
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

    // The zoom and full-screen controls sit in a strip above the map, clear of its drawing.
    const CONTROLS_INSET = BOARD_VIEW.insetTop

    let wrapper = $state<ScalingWrapper>()

    // The part of the frame the map shows, under the zoom strip.
    function viewOf(frame: HTMLElement): ViewSize {
        return { width: frame.clientWidth, height: frame.clientHeight - CONTROLS_INSET }
    }

    // The part of the board the frame shows now, in map units, read from where the map is drawn.
    function shownOf(frame: HTMLElement): BoardRect | undefined {
        const board = frame.querySelector('svg.board')?.getBoundingClientRect()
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

    function movedByHand() {
        resting = false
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
            }
        })
    }
</script>

<div class="wabash-table" data-testid="wabash-table">
    <DefaultTableLayout>
        {#snippet mobileControlsContent()}
            <HistoryControls
                enabledColor="text-[var(--wc-ink)]"
                disabledColor="text-[var(--wc-disabled)]"
                borderClass="border-[var(--wc-ink)] border-b-2"
            />
        {/snippet}
        {#snippet sideContent()}
            <div class="max-sm:hidden">
                <HistoryControls
                    enabledColor="text-[var(--wc-ink)]"
                    disabledColor="text-[var(--wc-disabled)]"
                    borderClass="rounded-lg border-2 border-[var(--wc-ink)]"
                />
            </div>
            <DefaultTabs
                playersTitle="Players"
                activeTabClass="py-1 px-3 bg-[var(--wc-ink)] border-2 border-transparent rounded-lg text-[var(--wc-panel)] font-semibold"
                inactiveTabClass="text-[var(--wc-ink)] py-1 px-3 rounded-lg border-2 border-transparent hover:border-[var(--wc-ink)] font-semibold"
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
                        bgColor="bg-[var(--wc-panel)]"
                        inputBgColor="bg-[var(--wc-panel)]"
                        inputBorderColor="border-[var(--wc-line)]"
                        borderColor="border-[var(--wc-line)]"
                    />
                {/snippet}
            </DefaultTabs>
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
                    <div class="board-frame" {@attach followPicks}>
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
                            <Board />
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
                    <div class="under">
                        {#if wideTable.current}
                            <RailroadsPanel />
                        {:else}
                            <TracksStrip layout="phone" />
                        {/if}
                    </div>
                </div>
            </div>
        {/snippet}
    </DefaultTableLayout>
</div>

<style>
    .wabash-table {
        background: var(--wc-table);
        color: var(--wc-ink);
    }

    /* The column's full width; the map's frame takes the rest of the height. */
    .action-area {
        flex-shrink: 0;
        overflow: hidden;
        margin: 0 8px;
        border: 1.5px solid var(--wc-ink);
        border-radius: 10px;
        background: var(--wc-panel);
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
        padding-bottom: 8px;
    }

    .board-frame {
        position: relative;
        flex: 1;
        min-height: 40dvh;
        overflow: hidden;
        margin: 8px 8px 0;
        border-radius: 6px;
        background: var(--wc-board-frame);
    }

    /* The track panels over the frame's left margin: HTML over the frame, like the zoom strip,
       never part of the map. They take no taps or gestures, so the map under them still does. */
    .map-panel {
        position: absolute;
        left: 8px;
        z-index: 1;
        pointer-events: none;
    }

    .map-panel.industry {
        bottom: 8px;
    }

    .under {
        flex-shrink: 0;
        margin: 8px 8px 0;
    }

    @media (max-width: 639px) {
        .action-area {
            margin: 0 6px;
        }

        .board-frame,
        .under {
            margin: 6px 6px 0;
        }

        /* A fixed height, so the map keeps its fit and any reveal when the panel above changes. */
        .board-frame {
            flex: none;
            height: 40dvh;
        }
    }
</style>

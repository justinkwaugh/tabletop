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
    import { fitsInView, targetsRect } from '$lib/utils/targetFocus.js'

    let { gameSession }: { gameSession: GameSession<WabashGameState, HydratedWabashGameState> } =
        $props()
    const session = untrack(() => {
        assert(gameSession instanceof WabashGameSession, 'Wabash Cannonball needs its own session')
        return gameSession
    })
    setGameSession(session)

    // The zoom and full-screen controls sit in a strip above the map, clear of its drawing.
    const CONTROLS_INSET = 44

    let wrapper = $state<ScalingWrapper>()

    // The room kept between the rings and the frame's edges when the map brings them into view.
    const REVEAL_MARGIN = 10

    // When rings appear, the map pans the least it can to show them all: on a phone it rests at a
    // cover fit that can leave them off screen. Nothing moves if they are already in view. When
    // they span more than the frame shows at the current scale, it zooms out just enough to show
    // them all, never below the fit of the whole map. Full screen shows more than the frame, so
    // there the focus may keep the scale and only centre them.
    const revealTargets: Attachment<HTMLElement> = (frame) => {
        const rect = targetsRect(
            [...session.buildTargets, ...session.developTargets].map((target) => target.hexId)
        )
        const view = wrapper
        if (rect && view) {
            untrack(() => {
                const scale = view.viewScale()
                const shown = {
                    width: frame.clientWidth,
                    height: frame.clientHeight - CONTROLS_INSET
                }
                if (fitsInView(rect, scale, shown, REVEAL_MARGIN)) {
                    view.revealRect(rect, { padding: REVEAL_MARGIN })
                } else {
                    view.focusRect(rect, { maxScale: scale, padding: REVEAL_MARGIN })
                }
            })
        }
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
                    <div class="top">
                        <div class="action-area">
                            <ActionArea />
                        </div>
                        {#if wideTable.current}
                            <TracksStrip />
                        {/if}
                    </div>
                    <div class="board-frame" {@attach revealTargets}>
                        <ScalingWrapper
                            bind:this={wrapper}
                            justify="center"
                            controls="top-left"
                            insetTop={CONTROLS_INSET}
                            maxScale={3}
                            maxFitScale={1.5}
                            coverBelowScale={0.6}
                            renderAtViewScale
                            expandable
                        >
                            <Board />
                        </ScalingWrapper>
                    </div>
                    <div class="under">
                        {#if wideTable.current}
                            <RailroadsPanel />
                        {:else}
                            <TracksStrip compact />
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

    .top {
        display: flex;
        flex-wrap: wrap;
        flex-shrink: 0;
        gap: 8px;
        margin: 0 8px;
    }

    /* Each keeps its natural width; when both do not fit, the tracks go under the action area. */
    .action-area {
        flex: 1 1 auto;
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

    .under {
        flex-shrink: 0;
        margin: 8px 8px 0;
    }

    @media (max-width: 639px) {
        .top {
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

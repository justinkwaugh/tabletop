<script lang="ts" module>
    export type PhoneColumns = {
        /** How much of the screen each side column peeks in beside the game column, in vw. */
        sidePeekVw?: number
        /** One swipe moves one column: from a side column to the game, never past it. */
        paged?: boolean
        /** The side columns' CSS width, in place of 320px. */
        sideWidth?: string
    }
</script>

<script lang="ts">
    import { onMount, untrack, type Snippet } from 'svelte'
    import { assertExists } from '@tabletop/common'
    import { MediaQuery } from 'svelte/reactivity'
    import GameToaster from './GameToaster.svelte'
    import { provideHistoryPanel } from './historyPanel.svelte.js'
    import { provideSideFold } from './sideFold.js'
    import { pageSideways, snapPosition, type SnapAlign } from '$lib/utils/sidewaysPages.js'
    import DebugPanel from './DebugPanel.svelte'
    import HistoryControls from './HistoryControls.svelte'
    import { getGameSession } from '$lib/model/gameSessionContext.js'

    let {
        mobileControlsContent,
        gameContent,
        sideContent,
        endContent,
        foldedSideContent,
        sideFolded = $bindable(false),
        debugContent,
        showSidebar = true,
        showEndSidebar = false,
        sideWidth,
        phoneColumns = {},
        horizontalPadding = 8,
        topPadding = 8
    }: {
        mobileControlsContent?: Snippet
        gameContent?: Snippet
        sideContent?: Snippet
        endContent?: Snippet
        foldedSideContent?: Snippet
        sideFolded?: boolean
        debugContent?: Snippet
        showSidebar?: boolean
        showEndSidebar?: boolean
        /** The side and end columns' CSS width above phone width, in place of 320px. */
        sideWidth?: string
        phoneColumns?: PhoneColumns
        horizontalPadding?: number
        topPadding?: number
    } = $props()

    let gameSession = getGameSession()

    const tailwindSmAndUp = new MediaQuery('min-width: 40rem')
    const offersSideFold = untrack(() => foldedSideContent !== undefined)
    const sideFoldable = $derived(offersSideFold && tailwindSmAndUp.current)
    const folded = $derived(sideFoldable && sideFolded)

    if (offersSideFold) {
        provideSideFold({
            get folded() {
                return folded
            }
        })
    }

    const historyPanel = provideHistoryPanel()
    onMount(() =>
        historyPanel.coverWith(() => {
            if (folded) sideFolded = false
        })
    )

    const sideColumns = $derived(Number(showSidebar) + Number(showEndSidebar))
    const phoneGameWidth = $derived(
        sideColumns ? `${100 - (phoneColumns.sidePeekVw ?? 10) * sideColumns}vw` : '100%'
    )

    // Side columns peek in at the game column's edges where it rests, which is also its snap point.
    const gameColumnRest: SnapAlign = $derived(
        showSidebar && showEndSidebar ? 'center' : showEndSidebar ? 'start' : 'end'
    )

    function scrollToGame(node: HTMLDivElement) {
        // Browsers drop the scroll position once the columns fit side by side, as on a phone turned
        // sideways, so returning to phone width opens on the game again.
        void tailwindSmAndUp.current
        const align = untrack(() => gameColumnRest)
        const frame = requestAnimationFrame(() => {
            const column = node.querySelector('.game-column')
            assertExists(column, 'The table always lays out its game column')
            node.scrollTo({ left: snapPosition(node, column, align), behavior: 'instant' })
        })
        return () => cancelAnimationFrame(frame)
    }

    const tableHeightMobileClass = 'max-sm:h-[calc(100dvh-var(--app-shell-height))]'
    const tableHeightDesktopClass = 'sm:h-[calc(100dvh-var(--app-shell-height))]'
    const tableInnerHeightMobileClass =
        'max-sm:h-[calc(100dvh-8px-var(--table-top-padding)-44px-var(--app-shell-height))]'
    const tableInnerHeightDesktopClass =
        'sm:h-[calc(100dvh-8px-var(--table-top-padding)-var(--app-shell-height))]'
</script>

<div
    class="flex w-full overflow-auto {tableHeightDesktopClass} {tableHeightMobileClass} box-border"
    style="--table-top-padding: {topPadding}px; --app-shell-height: calc(var(--app-navbar-height, 0px) + var(--app-banner-height, 0px)); --table-height-offset: var(--app-shell-height); --safe-area-right: env(safe-area-inset-right, 0px); --safe-area-bottom: env(safe-area-inset-bottom, 0px); --safe-area-left: env(safe-area-inset-left, 0px); padding: 0 var(--safe-area-right) var(--safe-area-bottom) var(--safe-area-left);"
>
    <div class="flex flex-col w-full">
        <div class="sm:hidden">
            {#if mobileControlsContent}
                {@render mobileControlsContent()}
            {:else}
                <HistoryControls borderClass="border-gray-700 border-b-2" />
            {/if}
        </div>
        <div
            {@attach scrollToGame}
            {@attach phoneColumns.paged && pageSideways}
            class="table-scroller w-full overflow-auto"
            class:paged-columns={phoneColumns.paged}
            style:--game-snap-align={gameColumnRest}
            style:--phone-side-width={phoneColumns.sideWidth}
        >
            <div
                class="p-2 w-full h-full flex flex-row justify-between items-start"
                style:padding-top={topPadding + 'px'}
                style:padding-inline={horizontalPadding + 'px'}
                style:--side-width={sideWidth}
            >
                {#if showSidebar}<div
                        class="side-column flex flex-col gap-2 shrink-0 grow-0 max-w-[90vw] {tableInnerHeightDesktopClass} {tableInnerHeightMobileClass}"
                        class:foldable-side={offersSideFold}
                        class:folded
                    >
                        {#if offersSideFold}
                            {#if folded && foldedSideContent}
                                {@render foldedSideContent()}
                            {/if}
                            <div class="side-content" class:folded inert={folded}>
                                {#if sideContent}
                                    {@render sideContent()}
                                {/if}
                            </div>
                        {:else if sideContent}
                            {@render sideContent()}
                        {/if}
                        {#if sideFoldable}
                            <button
                                type="button"
                                class="side-fold-tab"
                                aria-label={folded ? 'Show side panel' : 'Hide side panel'}
                                title={folded ? 'Show side panel' : 'Hide side panel'}
                                aria-expanded={!folded}
                                onclick={() => (sideFolded = !sideFolded)}
                            >
                                <svg viewBox="0 0 8 14" aria-hidden="true">
                                    <path d={folded ? 'M2 2 L6 7 L2 12' : 'M6 2 L2 7 L6 12'}></path>
                                </svg>
                            </button>
                        {/if}
                    </div>{/if}
                {#if offersSideFold}
                    <GameToaster />
                {/if}
                <div
                    class:ms-2={showSidebar}
                    class:beside-sidebar={showSidebar && !showEndSidebar}
                    class="game-column shrink grow sm:min-w-[320px] {tableInnerHeightDesktopClass} {tableInnerHeightMobileClass} flex flex-col overflow-auto"
                    class:me-2={showEndSidebar}
                    style:--table-inline-padding={`${horizontalPadding}px`}
                    style:--phone-game-width={phoneGameWidth}
                >
                    {#if gameContent}
                        {@render gameContent()}
                    {/if}
                </div>
                {#if showEndSidebar}<div
                        class="end-column flex flex-col gap-2 shrink-0 grow-0 box-content max-w-[90vw] {tableInnerHeightDesktopClass} {tableInnerHeightMobileClass}"
                        style:--table-inline-padding={`${horizontalPadding}px`}
                    >
                        {#if endContent}
                            {@render endContent()}
                        {/if}
                    </div>{/if}
                {#if gameSession.showDebug}
                    <div class="debug-column flex flex-col space-y-2 shrink-0 grow-0 w-[400px]">
                        {#if debugContent}
                            {@render debugContent()}
                        {:else}
                            <DebugPanel />
                        {/if}
                    </div>
                {/if}
            </div>
        </div>
    </div>
</div>

<style>
    .foldable-side {
        position: relative;
    }

    .foldable-side.folded {
        width: 48px;
        min-width: 48px;
    }

    .side-content {
        display: contents;
    }

    /* Kept mounted so its tabs and scroll positions survive the fold. */
    .side-content.folded {
        position: absolute;
        display: block;
        width: 0;
        overflow: hidden;
    }

    .side-fold-tab {
        position: absolute;
        top: 10px;
        right: -16px;
        z-index: 20;
        display: grid;
        place-items: center;
        width: 16px;
        height: 34px;
        border-radius: 0 6px 6px 0;
        color: var(--side-fold-tab-color, currentColor);
        background: var(--side-fold-tab-bg, color-mix(in srgb, currentColor 14%, transparent));
    }

    .side-fold-tab:hover {
        background: var(
            --side-fold-tab-hover-bg,
            color-mix(in srgb, currentColor 26%, transparent)
        );
    }

    .side-fold-tab svg {
        width: 7px;
        height: 12px;
        fill: none;
        stroke: currentColor;
        stroke-width: 1.6;
        stroke-linecap: round;
        stroke-linejoin: round;
    }

    /* Contains visually hidden labels, which otherwise escape the scroller's clip and widen the page. */
    .table-scroller {
        position: relative;
    }
    .side-column,
    .end-column {
        width: var(--side-width, 320px);
        min-width: var(--side-width, 320px);
    }
    /* Beside the sidebar the row scrolls sideways, and a scroller drops its end padding. */
    @media (width < 40rem) {
        .game-column {
            min-width: var(--phone-game-width);
        }
        .game-column.beside-sidebar,
        .end-column {
            padding-inline-end: var(--table-inline-padding);
        }
        .side-column,
        .end-column {
            width: var(--phone-side-width, 320px);
            min-width: var(--phone-side-width, 320px);
        }
        .paged-columns {
            scroll-snap-type: x mandatory;
        }
        .paged-columns .side-column,
        .paged-columns .game-column,
        .paged-columns .end-column,
        .paged-columns .debug-column {
            scroll-snap-stop: always;
        }
        .paged-columns .side-column {
            scroll-snap-align: start;
        }
        .paged-columns .game-column {
            scroll-snap-align: var(--game-snap-align);
        }
        .paged-columns .end-column,
        .paged-columns .debug-column {
            scroll-snap-align: end;
        }
    }
</style>

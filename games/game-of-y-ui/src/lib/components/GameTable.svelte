<script lang="ts">
    import type { Attachment } from 'svelte/attachments'
    import { devicePixelRatio } from 'svelte/reactivity/window'
    import { MediaQuery } from 'svelte/reactivity'
    import {
        DefaultTableLayout,
        DefaultTabs,
        type DefaultTab,
        GameChat,
        GameSession,
        HistoryControls,
        ScalingWrapper
    } from '@tabletop/frontend-components'
    import { assert } from '@tabletop/common'
    import type { HydratedYGameState, YGameState } from '@tabletop/game-of-y'
    import History from '$lib/components/History.svelte'
    import PlayersPanel from '$lib/components/PlayersPanel.svelte'
    import Board from '$lib/components/Board.svelte'
    import Header from '$lib/components/Header.svelte'
    import ActionCard from '$lib/components/ActionCard.svelte'
    import { LOOK_URLS } from '$lib/board/lookUrls.js'
    import OverlayToggle from '$lib/components/OverlayToggle.svelte'
    import SideRail from '$lib/components/SideRail.svelte'
    import { YGameSession } from '$lib/model/session.svelte.js'
    import { getGameSession, setGameSession } from '$lib/model/sessionContext.svelte.js'
    import { zoomLimits } from '$lib/board/zoom.js'

    let { gameSession }: { gameSession: GameSession<YGameState, HydratedYGameState> } = $props()
    assert(gameSession instanceof YGameSession, 'The Game of Y needs its own game session')
    setGameSession(gameSession)
    const session = getGameSession()

    // Zoomed in, the board is drawn whole at its size on screen, so the screen's pixel ratio sets
    // how far it may go.
    const zoom = $derived(
        zoomLimits(gameSession.gameState.board.shape, devicePixelRatio.current ?? 1)
    )

    // On a phone held sideways the side column folds to a rail, so the board has the width; a
    // fold or unfold the player makes holds until the phone turns.
    // Only a phone: a short desktop window keeps the desktop layout. The styles below repeat it.
    const sideways = new MediaQuery(
        '(max-height: 520px) and (orientation: landscape) and (pointer: coarse)'
    )
    let foldChoice: { sideways: boolean; folded: boolean } | undefined = $state()
    const sideFolded = $derived(
        foldChoice !== undefined && foldChoice.sideways === sideways.current
            ? foldChoice.folded
            : sideways.current
    )
    function foldSide(folded: boolean) {
        foldChoice = { sideways: sideways.current, folded }
    }

    let sideTab: DefaultTab | undefined = $state()
    function openSideAt(tab: DefaultTab) {
        sideTab = tab
        foldSide(false)
    }

    // The shared wrapper exposes full screen only as its dialog becoming modal.
    let expanded = $state(false)
    const watchExpansion: Attachment<HTMLElement> = (node) => {
        const dialog = node.closest('dialog')
        if (!dialog) return
        const read = () => {
            expanded = dialog.matches(':modal')
        }
        const observer = new MutationObserver(read)
        observer.observe(dialog, { attributes: true, attributeFilter: ['role'] })
        read()
        return () => observer.disconnect()
    }
</script>

<!-- Upright, the turn row runs over the prompt above the board; on a phone held sideways both
     stand to the right of the board with the view toggles under them, so the board takes the
     column's full height. Only on phones: desktops keep them above the board. -->
{#snippet turnControls()}
    {#if !sideways.current}
        <Header />
        <ActionCard />
    {/if}
{/snippet}

{#snippet toggles()}
    <OverlayToggle
        glyph="A1"
        label="Coordinates"
        pressed={session.showCoordinates}
        onToggle={() => session.toggleCoordinates()}
    />
    {#if session.isHexBoard}
        <OverlayToggle
            label="Hexagons"
            pressed={session.hexCells}
            onToggle={() => session.toggleHexCells()}
        >
            <!-- Two cells side by side. -->
            <svg
                viewBox="0 0 20 14"
                width="20"
                height="14"
                fill="none"
                stroke="currentColor"
                stroke-width="1.3"
                stroke-linejoin="round"
                aria-hidden="true"
            >
                <path
                    d="M5.5 1.5 L9.8 4 L9.8 10 L5.5 12.5 L1.2 10 L1.2 4 Z M9.8 4 L14.1 1.5 L18.4 4 L18.4 10 L14.1 12.5 L9.8 10"
                ></path>
            </svg>
        </OverlayToggle>
    {/if}
    <OverlayToggle
        label="Top-down view"
        title={session.topDownView ? 'Show tilted view' : 'Show top-down view'}
        pressed={session.topDownView}
        onToggle={() => session.toggleTopDownView()}
    >
        <!-- The board's outline seen from straight above. -->
        <svg
            viewBox="0 0 16 14"
            width="16"
            height="14"
            fill="none"
            stroke="currentColor"
            stroke-width="1.4"
            stroke-linejoin="round"
            aria-hidden="true"
        >
            <path d="M8 1.2 Q12.6 5.6 14.8 12.6 Q8 14.2 1.2 12.6 Q3.4 5.6 8 1.2 Z"></path>
        </svg>
    </OverlayToggle>
    <OverlayToggle
        label="Loose stones"
        pressed={session.looseStones}
        onToggle={() => session.toggleLooseStones()}
    >
        <!-- Three stones, set a little off a line. -->
        <svg
            viewBox="0 0 22 14"
            width="22"
            height="14"
            fill="none"
            stroke="currentColor"
            stroke-width="1.4"
            aria-hidden="true"
        >
            <circle cx="4.6" cy="7.9" r="2.7"></circle>
            <circle cx="11.2" cy="6.1" r="2.7"></circle>
            <circle cx="17.6" cy="7.6" r="2.7"></circle>
        </svg>
    </OverlayToggle>
{/snippet}

{#snippet beside()}
    <div class="beside-header">
        <Header />
    </div>
    <ActionCard />
    <div class="side-toggles flex flex-wrap justify-center gap-1.5">
        {@render toggles()}
    </div>
{/snippet}

<div class="y-table" style:--y-wood="url({LOOK_URLS['wood-kadon-flat']})">
    <DefaultTableLayout bind:sideFolded={() => sideFolded, foldSide}>
        {#snippet mobileControlsContent()}
            <!-- Faded controls in a colour that still shows on the panels. -->
            <HistoryControls
                enabledColor="text-(--y-ink)"
                disabledColor="text-(--y-control-off)"
                borderClass="border-b border-(--y-panel-edge)"
                bgClass="bg-(--y-panel) shadow-(--y-panel-shadow)"
            />
        {/snippet}
        {#snippet foldedSideContent()}
            <SideRail onopen={openSideAt} />
        {/snippet}
        {#snippet sideContent()}
            <div class="max-sm:hidden">
                <HistoryControls
                    enabledColor="text-(--y-ink)"
                    disabledColor="text-(--y-control-off)"
                    borderClass="rounded-lg border border-(--y-panel-edge)"
                    bgClass="rounded-lg bg-(--y-panel) shadow-(--y-panel-shadow)"
                />
            </div>
            <DefaultTabs
                bind:selectedTab={sideTab}
                activeTabClass="py-1 px-3 max-sm:[&_svg]:hidden bg-(--y-panel) shadow-(--y-panel-shadow) border-2 border-transparent rounded-lg text-(--y-ink)"
                inactiveTabClass="text-(--y-table-ink) py-1 px-3 max-sm:[&_svg]:hidden rounded-lg border-2 border-transparent hover:border-[rgb(60_40_20/0.25)]"
            >
                {#snippet playersPanel()}
                    <PlayersPanel />
                {/snippet}
                {#snippet history()}
                    <History />
                {/snippet}
                {#snippet chat()}
                    <GameChat
                        timeColor="text-(--y-ink-quiet)"
                        messageTextColor="text-(--y-ink)"
                        composerTextColor="text-(--y-ink)"
                        messageHoverColor="hover:bg-(--y-panel-hover)"
                        bgColor="bg-(--y-panel) shadow-(--y-panel-shadow)"
                        inputBgColor="bg-(--y-panel-inset)"
                        inputBorderColor="border-(--y-panel-rule)"
                        borderColor="border-(--y-panel-edge)"
                    />
                {/snippet}
            </DefaultTabs>
        {/snippet}
        {#snippet gameContent()}
            <div class="shrink-0">
                {@render turnControls()}
            </div>
            <div class="board-side grow-0 overflow-hidden pt-2">
                <ScalingWrapper
                    justify={sideways.current ? 'right' : 'center'}
                    controls="bottom-left"
                    maxScale={zoom.maxScale}
                    maxFitScale={zoom.maxFitScale}
                    renderAtViewScale
                    expandable
                >
                    <Board />
                    {#snippet overlay()}
                        {#if sideways.current}
                            <!-- In the room kept clear to the right of the board; the overlay
                                 shows in full screen too. -->
                            <div class="beside pointer-events-auto absolute top-0 bottom-0 z-10">
                                {@render beside()}
                            </div>
                        {:else}
                            <div
                                class="pointer-events-auto absolute right-3 bottom-2 z-10 flex items-center gap-1.5"
                            >
                                {@render toggles()}
                            </div>
                        {/if}
                    {/snippet}
                    {#snippet toolbar()}
                        <!-- Full screen is a modal dialog, so the turn controls must come inside it. -->
                        <div {@attach watchExpansion}>
                            {#if expanded}
                                <!-- The dialog paints its own dim backdrop, so full screen redraws the table behind the board. -->
                                <div class="fullscreen-backdrop" aria-hidden="true"></div>
                                <div class="fullscreen-controls">
                                    {@render turnControls()}
                                </div>
                            {/if}
                        </div>
                    {/snippet}
                </ScalingWrapper>
            </div>
        {/snippet}
    </DefaultTableLayout>
</div>

<style>
    .y-table {
        position: relative;
        isolation: isolate;
        background: var(--y-table);
        touch-action: manipulation;
        color: var(--y-table-ink);
    }

    /* DefaultTableLayout leaves a tenth of a phone screen showing the sidebar's edge.
       The history controls sit above the table there, so the board takes all but a
       sliver of the narrower player cards; the tabs drop their icons to fit. */
    @media (width < 40rem) {
        .y-table :global(.game-column.game-column) {
            min-width: calc(100vw - 20px);
        }

        .y-table :global(div:has(+ .game-column)) {
            width: 260px;
            min-width: 260px;
        }
    }

    .board-side {
        flex: 1;
        min-height: 40dvh;
    }

    /* On a phone held sideways the board's surface keeps room at its right for the turn row, the
       prompt and the toggles, drawn there from the overlay, compact, and scrolling if a very short
       screen can't hold them. The board stands beside them, leaving the zoom controls room at the
       bottom left. */
    .beside {
        --beside-width: min(250px, 36vw);
        right: calc(-1 * (var(--beside-width) + 8px));
        width: var(--beside-width);
        display: flex;
        flex-direction: column;
        gap: 6px;
        overflow-y: auto;
    }

    .beside-header :global(> div) {
        height: 32px;
        padding-inline: 4px;
    }

    .beside-header :global(.header-grid) {
        font-size: 14px;
        white-space: nowrap;
    }

    .beside :global(.action-card) {
        margin: 0 0 3px;
    }

    .beside :global(.panel.panel) {
        min-height: 0;
        padding-inline: 8px;
        font-size: 16px;
    }

    /* The wrapper sets the surface's padding inline, so this must override it. */
    @media (max-height: 520px) and (orientation: landscape) and (pointer: coarse) {
        .board-side {
            min-height: 0;
            padding-top: 0;
        }

        .y-table :global(.scaling-surface) {
            padding-right: calc(min(250px, 36vw) + 16px) !important;
        }
    }

    .fullscreen-backdrop {
        background: var(--y-table-deep);
        position: fixed;
        inset: 0;
        z-index: -2;
        pointer-events: none;
    }

    .fullscreen-controls {
        padding-bottom: 8px;
    }
</style>

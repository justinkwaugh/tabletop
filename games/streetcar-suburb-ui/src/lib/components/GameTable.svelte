<script lang="ts">
    import { untrack } from 'svelte'
    import { devicePixelRatio } from 'svelte/reactivity/window'
    import { MediaQuery } from 'svelte/reactivity'
    import {
        CustomFont,
        DefaultTableLayout,
        DefaultTabs,
        type DefaultTab,
        GameChat,
        GameSession,
        HistoryControls,
        ScalingWrapper
    } from '@tabletop/frontend-components'
    import { assert, assertExists } from '@tabletop/common'
    import type { StreetcarGameState, HydratedStreetcarGameState } from '@tabletop/streetcar-suburb'
    import Cabin from '$lib/fonts/Cabin.woff2'
    import Righteous from '$lib/fonts/Righteous.woff2'
    import zoningMap from '$lib/images/zoning-map.webp'
    import History from '$lib/components/History.svelte'
    import PlayersPanel from '$lib/components/PlayersPanel.svelte'
    import Board from '$lib/components/Board.svelte'
    import ScoreStrip from '$lib/components/ScoreStrip.svelte'
    import TurnCard from '$lib/components/TurnCard.svelte'
    import ViewMenu from '$lib/components/ViewMenu.svelte'
    import SideRail from '$lib/components/SideRail.svelte'
    import { StreetcarGameSession } from '$lib/model/session.svelte.js'
    import { getGameSession, setGameSession } from '$lib/model/sessionContext.svelte.js'
    import { zoomLimits } from '$lib/board/zoom.js'

    let {
        gameSession
    }: { gameSession: GameSession<StreetcarGameState, HydratedStreetcarGameState> } = $props()
    // The table keeps the session it is mounted with: another game mounts another table.
    const mounted = untrack(() => gameSession)
    assert(mounted instanceof StreetcarGameSession, 'Streetcar Suburb needs its own game session')
    setGameSession(mounted)
    const session = getGameSession()

    // A city's zoning map in dark slate, darker towards the edges, so the board is the brightest
    // thing on the table.
    const TABLE = `radial-gradient(ellipse at 50% 45%, rgb(0 0 0 / 0) 45%, rgb(0 0 0 / 0.4) 100%), url(${zoningMap}) 50% 50% / cover, #1f2326`

    // Zoomed in, the board is drawn whole at its size on screen, so the screen's pixel ratio sets
    // how far it may go.
    const zoom = $derived(zoomLimits(devicePixelRatio.current ?? 1))

    // Only a phone: a short desktop window keeps the desktop layout, and the styles below repeat it.
    // A fold or unfold the player makes holds until the phone turns.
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

    // As DefaultTableLayout, whose columns are pages a phone swipes between below this.
    const phone = new MediaQuery('width < 40rem')
    let table: HTMLElement | undefined = $state()
    function turnTo(column: 'side' | 'board') {
        const columns = table?.querySelector('.table-scroller')
        assertExists(columns, 'The table lays its columns out in a scroller')
        columns.scrollTo({ left: column === 'side' ? 0 : columns.scrollWidth, behavior: 'smooth' })
    }
    function showPlayers() {
        sideTab = 'players'
        turnTo('side')
    }

    let expanded = $state(false)
</script>

<CustomFont fontFamily="Streetcar Righteous" url={Righteous} format="woff2" />
<CustomFont fontFamily="Streetcar Cabin" url={Cabin} format="woff2" fontWeight="400 700" />

<!-- Only on a phone held sideways do these stand beside the board, so it takes the column's full height. -->
{#snippet turnControls()}
    {#if !sideways.current}
        <TurnCard />
    {/if}
{/snippet}

<!-- The menu heads the panel and opens down over it: below the action card there is too little
     room. -->
{#snippet beside()}
    <div class="beside" class:on-page={!expanded}>
        <div class="flex justify-end">
            <ViewMenu drop="down" />
        </div>
        <TurnCard />
    </div>
{/snippet}

<div class="sc-table" bind:this={table} style:--sc-table={TABLE}>
    <DefaultTableLayout
        bind:sideFolded={() => sideFolded, foldSide}
        horizontalPadding={phone.current ? 0 : 8}
        phoneColumns={{ sidePeekVw: 0, paged: true, sideWidth: '90vw' }}
    >
        {#snippet mobileControlsContent()}
            <HistoryControls
                enabledColor="text-(--sc-ink)"
                disabledColor="text-(--sc-control-off)"
                borderClass="border-b border-(--sc-panel-rule)"
                bgClass="bg-(--sc-panel)"
            />
        {/snippet}
        {#snippet foldedSideContent()}
            <SideRail onopen={openSideAt} />
        {/snippet}
        {#snippet sideContent()}
            <div class="max-sm:hidden">
                <HistoryControls
                    enabledColor="text-(--sc-ink)"
                    disabledColor="text-(--sc-control-off)"
                    borderClass="rounded-lg"
                    bgClass="bg-(--sc-panel) shadow-(--sc-control-shadow)"
                />
            </div>
            <DefaultTabs
                bind:selectedTab={sideTab}
                activeTabClass="py-1 px-3 max-sm:[&_svg]:hidden bg-(--sc-panel) shadow-(--sc-control-shadow) border-2 border-transparent rounded-lg text-(--sc-accent) font-semibold"
                inactiveTabClass="text-(--sc-table-ink) py-1 px-3 max-sm:[&_svg]:hidden rounded-lg border-2 border-transparent bg-(--sc-chip) hover:border-[rgb(240_232_210/0.3)]"
            >
                {#snippet playersPanel()}
                    <PlayersPanel />
                {/snippet}
                {#snippet history()}
                    <History onreplay={() => turnTo('board')} />
                {/snippet}
                {#snippet chat()}
                    <div class="sc-chat contents">
                        <GameChat
                            timeColor="text-(--sc-ink-quiet)"
                            messageTextColor="text-(--sc-ink)"
                            composerTextColor="text-(--sc-ink)"
                            messageHoverColor="hover:bg-(--sc-panel-hover)"
                            bgColor="bg-(--sc-panel) shadow-(--sc-panel-shadow)"
                            inputBgColor="bg-(--sc-panel-inset)"
                            inputBorderColor="border-(--sc-panel-rule)"
                            borderColor="border-(--sc-panel-edge)"
                        />
                    </div>
                {/snippet}
            </DefaultTabs>
        {/snippet}
        {#snippet gameContent()}
            <div class="shrink-0">
                {#if phone.current}<ScoreStrip onopen={showPlayers} />{/if}
                {@render turnControls()}
            </div>
            <div class="board-side grow-0 overflow-hidden pt-2">
                <ScalingWrapper
                    bind:expanded
                    beside={sideways.current ? beside : undefined}
                    justify={sideways.current ? 'right' : 'center'}
                    controls={sideways.current ? 'bottom-right' : 'bottom-left'}
                    maxScale={zoom.maxScale}
                    maxFitScale={zoom.maxFitScale}
                    renderAtViewScale
                    expandable
                >
                    <Board controlsBelow={!sideways.current} />
                    {#snippet overlay()}
                        {#if !sideways.current}
                            <div class="pointer-events-auto absolute right-3 bottom-2 z-10">
                                <ViewMenu />
                            </div>
                        {/if}
                    {/snippet}
                    {#snippet toolbar()}
                        {#if expanded}
                            <!-- The table drawn round the board, as the page draws it. -->
                            <div class="full-screen-table" aria-hidden="true"></div>
                            <div class="full-screen-controls">
                                {@render turnControls()}
                            </div>
                        {/if}
                    {/snippet}
                </ScalingWrapper>
            </div>
        {/snippet}
    </DefaultTableLayout>
</div>

<style>
    .sc-table {
        position: relative;
        isolation: isolate;
        background: var(--sc-table);
        touch-action: manipulation;
        color: var(--sc-table-ink);
        font-family: var(--sc-body);
        font-weight: 500;
        --beside-width: min(250px, 36vw);
        /* The zoom buttons sit on a panel. */
        --zoom-controls-border: 0;
        --zoom-controls-radius: 999px;
        --zoom-controls-padding: 4px 12px;
        --zoom-controls-background: var(--sc-panel);
        --zoom-controls-shadow: var(--sc-control-shadow);
        --zoom-controls-color: var(--sc-ink);
        --zoom-controls-off-color: var(--sc-control-off);
    }

    /* Each page of the columns keeps its own edge. */
    @media (width < 40rem) {
        .sc-table :global(.side-column) {
            padding-inline: 8px;
        }
    }

    .board-side {
        flex: 1;
        min-height: 40dvh;
    }

    /* Compact, over the zoom buttons, and scrolling if a very short screen can't hold them. */
    .beside {
        display: flex;
        flex-direction: column;
        gap: 6px;
        width: var(--beside-width);
        height: calc(100% - 46px);
        overflow-y: auto;
    }

    /* As full screen's padding parts it from the edge. */
    .beside.on-page {
        margin-right: 8px;
    }

    .beside :global(.turn-card) {
        flex-shrink: 0;
        width: 100%;
        margin: 0 0 3px;
    }

    .beside :global(.panel.panel) {
        min-height: 0;
        padding-inline: 8px;
        font-size: 16px;
    }

    @media (max-height: 520px) and (orientation: landscape) and (pointer: coarse) {
        /* The zoom buttons stand out from the board's corner, under the panel beside it: no corner
           of the board's own is clear of its lots at every size. */
        .sc-table {
            --zoom-controls-margin: 0 calc(-1 * var(--beside-width)) 8px 0;
        }

        .board-side {
            min-height: 0;
            padding-top: 0;
        }
    }

    .full-screen-table {
        background: var(--sc-table);
        position: fixed;
        inset: 0;
        z-index: -2;
        pointer-events: none;
    }

    .full-screen-controls {
        padding-block: 8px;
    }
</style>

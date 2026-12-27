<script lang="ts">
    import { untrack } from 'svelte'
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
    import { assert, assertExists } from '@tabletop/common'
    import type { AmazonsGameState, HydratedAmazonsGameState } from '@tabletop/amazons'
    import History from '$lib/components/History.svelte'
    import PlayersPanel from '$lib/components/PlayersPanel.svelte'
    import Board from '$lib/components/Board.svelte'
    import Header from '$lib/components/Header.svelte'
    import ActionCard from '$lib/components/ActionCard.svelte'
    import ViewMenu from '$lib/components/ViewMenu.svelte'
    import PlayerStrip from '$lib/components/PlayerStrip.svelte'
    import SideRail from '$lib/components/SideRail.svelte'
    import { AmazonsGameSession } from '$lib/model/session.svelte.js'
    import { getGameSession, setGameSession } from '$lib/model/sessionContext.svelte.js'
    import { zoomLimits } from '$lib/board/zoom.js'
    import { CustomFont } from '@tabletop/frontend-components'
    import MarcellusFont from '$lib/fonts/Marcellus.woff2'

    let { gameSession }: { gameSession: GameSession<AmazonsGameState, HydratedAmazonsGameState> } =
        $props()
    // The table keeps the session it is mounted with: another game mounts another table.
    const mounted = untrack(() => gameSession)
    assert(mounted instanceof AmazonsGameSession, 'Amazons needs its own game session')
    setGameSession(mounted)
    const session = getGameSession()

    // Zoomed in, the board is drawn whole at its size on screen, so the screen's pixel ratio sets
    // how far it may go.
    const zoom = $derived(zoomLimits(devicePixelRatio.current ?? 1))

    // Below 40rem DefaultTableLayout lies its columns side by side past the screen's edge. Only
    // upright does the game column show the small player cards: held sideways, however narrow,
    // the board keeps the height.
    const uprightPhone = new MediaQuery('(width < 40rem) and (orientation: portrait)')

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

    // The columns a phone swipes between, the players' the first.
    let table: HTMLElement | undefined = $state()
    function showPlayers() {
        sideTab = 'players'
        const columns = table?.querySelector('.table-scroller')
        assertExists(columns, 'The table lays its columns out in a scroller')
        columns.scrollTo({ left: 0, behavior: 'smooth' })
    }

    let expanded = $state(false)
    let fullScreenTable: HTMLElement | undefined = $state()
</script>

<!-- Upright, the turn row runs over the prompt above the board; on a phone held sideways both
     stand to the right of the board with the view menu under them, so the board takes the
     column's full height. Only on phones: desktops keep them above the board. -->
{#snippet turnControls()}
    {#if !sideways.current}
        <Header />
        <ActionCard />
    {/if}
{/snippet}

{#snippet beside()}
    <div class="beside" class:on-page={!expanded}>
        <div class="beside-header">
            <Header />
        </div>
        <ActionCard />
        <div class="beside-menu">
            <ViewMenu />
        </div>
    </div>
{/snippet}

<CustomFont fontFamily="Amazons Marcellus" url={MarcellusFont} format="woff2" />

<div class="amazons-table" bind:this={table}>
    <DefaultTableLayout
        bind:sideFolded={() => sideFolded, foldSide}
        phoneColumns={{ sidePeekVw: 0, paged: true, sideWidth: '90vw' }}
    >
        {#snippet mobileControlsContent()}
            <!-- Faded controls in a colour that still shows on the panels. -->
            <HistoryControls
                enabledColor="text-(--amazons-ink)"
                disabledColor="text-(--amazons-control-off)"
                borderClass=""
                bgClass="amazons-stone"
            />
        {/snippet}
        {#snippet foldedSideContent()}
            <SideRail onopen={openSideAt} />
        {/snippet}
        {#snippet sideContent()}
            <div class="max-sm:hidden">
                <HistoryControls
                    enabledColor="text-(--amazons-ink)"
                    disabledColor="text-(--amazons-control-off)"
                    borderClass="rounded"
                    bgClass="amazons-stone"
                />
            </div>
            <DefaultTabs
                bind:selectedTab={sideTab}
                activeTabClass="amazons-tab amazons-stone py-[6px] px-[10px] max-sm:[&_svg]:hidden rounded"
                inactiveTabClass="amazons-tab text-(--amazons-table-ink) py-1 px-2 max-sm:[&_svg]:hidden rounded border-2 border-transparent hover:border-[rgb(230_225_200/0.3)]"
            >
                {#snippet playersPanel()}
                    <PlayersPanel />
                {/snippet}
                {#snippet history()}
                    <History />
                {/snippet}
                {#snippet chat()}
                    <GameChat
                        timeColor="text-(--amazons-ink-quiet)"
                        messageTextColor="text-(--amazons-ink)"
                        composerTextColor="text-(--amazons-ink)"
                        messageHoverColor="hover:bg-(--amazons-panel-hover)"
                        bgColor="amazons-stone"
                        inputBgColor="bg-(--amazons-panel-inset)"
                        inputBorderColor="border-(--amazons-panel-rule)"
                        borderColor="border-transparent rounded"
                    />
                {/snippet}
            </DefaultTabs>
        {/snippet}
        {#snippet gameContent()}
            {#if uprightPhone.current}
                <div class="shrink-0"><PlayerStrip onopen={showPlayers} /></div>
            {/if}
            <div class="shrink-0">
                {@render turnControls()}
            </div>
            <div class="board-side grow-0 overflow-hidden pt-2">
                <ScalingWrapper
                    bind:expanded
                    beside={sideways.current ? beside : undefined}
                    justify={sideways.current ? 'right' : 'center'}
                    controls="bottom-left"
                    maxScale={zoom.maxScale}
                    maxFitScale={zoom.maxFitScale}
                    renderAtViewScale
                    expandable
                >
                    <Board {fullScreenTable} />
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
                            <div
                                class="full-screen-table"
                                aria-hidden="true"
                                bind:this={fullScreenTable}
                            ></div>
                            <div class="fullscreen-controls">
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
    .amazons-table {
        position: relative;
        isolation: isolate;
        background: var(--amazons-table);
        touch-action: manipulation;
        color: var(--amazons-table-ink);
        /* The zoom buttons are a slab of the board's stone on its ledge, in the stone's ink. */
        --zoom-controls-border: 0;
        --zoom-controls-radius: 4px;
        --zoom-controls-background: var(--amazons-slab);
        --zoom-controls-shadow:
            inset 0 0 0 1px rgb(60 50 30 / 0.35), inset 0 1px 0 rgb(255 250 230 / 0.45),
            0 2px 0 #6d6350, 0 3px 6px rgb(10 15 5 / 0.35);
        --zoom-controls-color: var(--amazons-ink);
        --zoom-controls-off-color: var(--amazons-control-off);
    }

    .board-side {
        flex: 1;
        min-height: 40dvh;
    }

    /* The turn row, the prompt and the view menu, beside the board on a phone held sideways:
       compact, and scrolling if a very short screen can't hold them. */
    .beside {
        display: flex;
        flex-direction: column;
        gap: 6px;
        width: min(250px, 36vw);
        height: 100%;
        overflow-y: auto;
    }

    .beside.on-page {
        margin: 0 8px;
    }

    /* At the column's foot, its list opening up over the prompt. */
    .beside-menu {
        display: flex;
        justify-content: flex-end;
        margin-top: auto;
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

    @media (max-height: 520px) and (orientation: landscape) and (pointer: coarse) {
        .board-side {
            min-height: 0;
            padding-top: 0;
        }
    }

    .full-screen-table {
        background: var(--amazons-table-deep);
        position: fixed;
        inset: 0;
        z-index: -2;
        pointer-events: none;
    }

    .fullscreen-controls {
        padding-bottom: 8px;
    }
</style>

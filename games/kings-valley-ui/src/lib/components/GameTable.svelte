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
    import { assert } from '@tabletop/common'
    import type { KingsValleyGameState, HydratedKingsValleyGameState } from '@tabletop/kings-valley'
    import History from '$lib/components/History.svelte'
    import PlayersPanel from '$lib/components/PlayersPanel.svelte'
    import Board from '$lib/components/Board.svelte'
    import Header from '$lib/components/Header.svelte'
    import ActionCard from '$lib/components/ActionCard.svelte'
    import ViewMenu from '$lib/components/ViewMenu.svelte'
    import SideRail from '$lib/components/SideRail.svelte'
    import { KingsValleyGameSession } from '$lib/model/session.svelte.js'
    import { getGameSession, setGameSession } from '$lib/model/sessionContext.svelte.js'
    import { zoomLimits } from '$lib/board/zoom.js'

    let {
        gameSession
    }: { gameSession: GameSession<KingsValleyGameState, HydratedKingsValleyGameState> } = $props()
    // The table keeps the session it is mounted with: another game mounts another table.
    const mounted = untrack(() => gameSession)
    assert(mounted instanceof KingsValleyGameSession, "King's Valley needs its own game session")
    setGameSession(mounted)
    const session = getGameSession()

    // Zoomed in, the board is drawn whole at its size on screen, so the screen's pixel ratio sets
    // how far it may go.
    const zoom = $derived(zoomLimits(session.gameState.board.layout, devicePixelRatio.current ?? 1))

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

    let expanded = $state(false)
</script>

<!-- Only on a phone held sideways do these stand beside the board, so it takes the column's full height. -->
{#snippet turnControls()}
    {#if !sideways.current}
        <Header />
        <ActionCard />
    {/if}
{/snippet}

{#snippet toggles()}
    <ViewMenu />
{/snippet}

<!-- The menu heads the panel and opens down over it: below the action card there is too little
     room. -->
{#snippet beside()}
    <div class="beside" class:on-page={!expanded}>
        <div class="side-toggles flex justify-end">
            <ViewMenu drop="down" />
        </div>
        <div class="beside-header">
            <Header />
        </div>
        <ActionCard />
    </div>
{/snippet}

<div class="kv-table" class:trident={session.boardStyle === 'trident'}>
    <DefaultTableLayout bind:sideFolded={() => sideFolded, foldSide}>
        {#snippet mobileControlsContent()}
            <HistoryControls
                enabledColor="text-(--kv-ink)"
                disabledColor="text-(--kv-control-off)"
                borderClass="border-b border-(--kv-panel-rule)"
                bgClass="bg-(--kv-panel) bg-(image:--kv-stone)"
            />
        {/snippet}
        {#snippet foldedSideContent()}
            <SideRail onopen={openSideAt} />
        {/snippet}
        {#snippet sideContent()}
            <div class="max-sm:hidden">
                <HistoryControls
                    enabledColor="text-(--kv-ink)"
                    disabledColor="text-(--kv-control-off)"
                    borderClass="rounded-lg"
                    bgClass="bg-(--kv-panel) bg-(image:--kv-stone) shadow-(--kv-control-shadow)"
                />
            </div>
            <DefaultTabs
                bind:selectedTab={sideTab}
                activeTabClass="py-1 px-3 max-sm:[&_svg]:hidden bg-(--kv-panel) bg-(image:--kv-stone) shadow-(--kv-control-shadow) border-2 border-transparent rounded-lg text-(--kv-accent) font-(family-name:--kv-serif)"
                inactiveTabClass="text-(--kv-table-ink) font-(family-name:--kv-serif) py-1 px-3 max-sm:[&_svg]:hidden rounded-lg border-2 border-transparent hover:border-[rgb(230_225_200/0.3)]"
            >
                {#snippet playersPanel()}
                    <PlayersPanel />
                {/snippet}
                {#snippet history()}
                    <History />
                {/snippet}
                {#snippet chat()}
                    <div class="kv-chat contents">
                        <GameChat
                            timeColor="text-(--kv-ink-quiet)"
                            messageTextColor="text-(--kv-ink)"
                            composerTextColor="text-(--kv-ink)"
                            messageHoverColor="hover:bg-(--kv-panel-hover)"
                            bgColor="bg-(--kv-panel) bg-(image:--kv-stone) shadow-(--kv-panel-shadow)"
                            inputBgColor="bg-(--kv-panel-inset)"
                            inputBorderColor="border-(--kv-panel-rule)"
                            borderColor="border-(--kv-panel-edge)"
                        />
                    </div>
                {/snippet}
            </DefaultTabs>
        {/snippet}
        {#snippet gameContent()}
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
                    <Board />
                    {#snippet overlay()}
                        {#if !sideways.current}
                            <div
                                class="pointer-events-auto absolute right-3 bottom-2 z-10 flex items-center gap-1.5"
                            >
                                {@render toggles()}
                            </div>
                        {/if}
                    {/snippet}
                    {#snippet toolbar()}
                        {#if expanded}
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
    .kv-table {
        position: relative;
        isolation: isolate;
        background: var(--kv-table);
        touch-action: manipulation;
        color: var(--kv-table-ink);
        --zoom-controls-border: 0;
        --zoom-controls-radius: 999px;
        --zoom-controls-padding: 4px 12px;
        --zoom-controls-background: var(--kv-stone);
        --zoom-controls-shadow: var(--kv-control-shadow);
        --full-screen-background: var(--kv-table);
    }

    .kv-table.trident {
        --kv-table: var(--kv-table-trident);
    }

    /* DefaultTableLayout leaves a tenth of a phone screen showing the sidebar's edge. */
    @media (width < 40rem) {
        .kv-table :global(.game-column.game-column) {
            min-width: calc(100vw - 20px);
        }

        .kv-table :global(div:has(+ .game-column)) {
            width: 260px;
            min-width: 260px;
        }
    }

    .board-side {
        flex: 1;
        min-height: 40dvh;
    }

    /* Compact, and scrolling if a very short screen can't hold them. */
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

    .beside-header :global(> div) {
        height: 32px;
        padding-inline: 4px;
    }

    .beside-header :global(.header-grid) {
        font-size: 14px;
        white-space: nowrap;
    }

    .beside :global(.action-card) {
        width: 100%;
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

    /* The chat colours each speaker's dot by their side alone, so the rims are matched to the
       fills runtime.ts gives the Stag and the Dragon. */
    .kv-chat :global(.author-dot[style*='rgb(214, 166, 44)']) {
        box-shadow: 0 0 0 1.5px var(--kv-stag-rim);
    }

    .kv-chat :global(.author-dot[style*='rgb(29, 37, 36)']) {
        box-shadow: 0 0 0 1.5px var(--kv-dragon-rim);
    }

    .fullscreen-controls {
        padding-bottom: 8px;
    }
</style>

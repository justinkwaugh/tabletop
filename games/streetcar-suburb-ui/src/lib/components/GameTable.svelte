<script lang="ts">
    import { untrack } from 'svelte'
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
    import type { StreetcarGameState, HydratedStreetcarGameState } from '@tabletop/streetcar-suburb'
    import History from '$lib/components/History.svelte'
    import PlayersPanel from '$lib/components/PlayersPanel.svelte'
    import BackgroundTrial, { trial } from '$lib/components/BackgroundTrial.svelte'
    import Board from '$lib/components/Board.svelte'
    import Header from '$lib/components/Header.svelte'
    import ActionCard from '$lib/components/ActionCard.svelte'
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
    <div class="side-toggles flex justify-end">
        <ViewMenu drop="down" />
    </div>
    <div class="beside-header">
        <Header />
    </div>
    <ActionCard />
{/snippet}

<div
    class="sc-table"
    class:abstract={session.boardStyle === 'abstract'}
    style:--sc-table={trial.choice.table}
    style:--sc-table-ink={trial.choice.ink}
>
    <BackgroundTrial />
    <DefaultTableLayout bind:sideFolded={() => sideFolded, foldSide}>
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
                inactiveTabClass="text-(--sc-table-ink) py-1 px-3 max-sm:[&_svg]:hidden rounded-lg border-2 border-transparent hover:border-[rgb(240_232_210/0.3)]"
            >
                {#snippet playersPanel()}
                    <PlayersPanel />
                {/snippet}
                {#snippet history()}
                    <History />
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
    .sc-table {
        position: relative;
        isolation: isolate;
        background: var(--sc-table);
        touch-action: manipulation;
        color: var(--sc-table-ink);
    }

    .sc-table.abstract {
        --sc-table: var(--sc-table-abstract);
    }

    /* DefaultTableLayout leaves a tenth of a phone screen showing the sidebar's edge. */
    @media (width < 40rem) {
        .sc-table :global(.game-column.game-column) {
            min-width: calc(100vw - 20px);
        }

        .sc-table :global(div:has(+ .game-column)) {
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
        width: 100%;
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

        .sc-table :global(.scaling-surface) {
            padding-right: calc(min(250px, 36vw) + 16px) !important;
        }
    }

    /* The wrapper draws its zoom buttons on a glass bar; here they sit on a panel. */
    .sc-table :global(div:has(> button[aria-label='Zoom in'])) {
        border: 0;
        border-radius: 999px;
        padding-inline: 12px;
        background: var(--sc-panel);
        box-shadow: var(--sc-control-shadow);
        color: var(--sc-ink);
    }

    .fullscreen-backdrop {
        background: var(--sc-table);
        position: fixed;
        inset: 0;
        z-index: -2;
        pointer-events: none;
    }

    .fullscreen-controls {
        padding-bottom: 8px;
    }
</style>

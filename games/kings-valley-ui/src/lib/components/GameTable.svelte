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
    assert(
        gameSession instanceof KingsValleyGameSession,
        "King's Valley needs its own game session"
    )
    setGameSession(gameSession)
    const session = getGameSession()

    // Zoomed in, the board is drawn whole at its size on screen, so the screen's pixel ratio sets
    // how far it may go.
    const zoom = $derived(zoomLimits(session.gameState.board.layout, devicePixelRatio.current ?? 1))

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
    <ViewMenu />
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

<div class="kv-table">
    <DefaultTableLayout bind:sideFolded={() => sideFolded, foldSide}>
        {#snippet mobileControlsContent()}
            <!-- A strip of the stone, ruled off in gold beneath. -->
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
    .kv-table {
        position: relative;
        isolation: isolate;
        background: var(--kv-table);
        touch-action: manipulation;
        color: var(--kv-table-ink);
    }

    /* DefaultTableLayout leaves a tenth of a phone screen showing the sidebar's edge.
       The history controls sit above the table there, so the board takes all but a
       sliver of the narrower player cards; the tabs drop their icons to fit. */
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

        .kv-table :global(.scaling-surface) {
            padding-right: calc(min(250px, 36vw) + 16px) !important;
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

    /* The wrapper draws its zoom buttons on a dark glass bar of its own; here they sit on the
       stone, as the view menu's opener beside them. */
    .kv-table :global(div:has(> button[aria-label='Zoom in'])) {
        border: 0;
        border-radius: 999px;
        padding-inline: 12px;
        background: var(--kv-stone);
        box-shadow: var(--kv-control-shadow);
    }

    .fullscreen-backdrop {
        background: var(--kv-table);
        position: fixed;
        inset: 0;
        z-index: -2;
        pointer-events: none;
    }

    .fullscreen-controls {
        padding-bottom: 8px;
    }
</style>

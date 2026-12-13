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
    import type { AmazonsGameState, HydratedAmazonsGameState } from '@tabletop/amazons'
    import History from '$lib/components/History.svelte'
    import PlayersPanel from '$lib/components/PlayersPanel.svelte'
    import Board from '$lib/components/Board.svelte'
    import Header from '$lib/components/Header.svelte'
    import ActionCard from '$lib/components/ActionCard.svelte'
    import OverlayToggle from '$lib/components/OverlayToggle.svelte'
    import SideRail from '$lib/components/SideRail.svelte'
    import { AmazonsGameSession } from '$lib/model/session.svelte.js'
    import { getGameSession, setGameSession } from '$lib/model/sessionContext.svelte.js'
    import { zoomLimits } from '$lib/board/zoom.js'

    let { gameSession }: { gameSession: GameSession<AmazonsGameState, HydratedAmazonsGameState> } =
        $props()
    assert(gameSession instanceof AmazonsGameSession, 'Amazons needs its own game session')
    setGameSession(gameSession)
    const session = getGameSession()

    // Zoomed in, the board is drawn whole at its size on screen, so the screen's pixel ratio sets
    // how far it may go.
    const zoom = $derived(zoomLimits(devicePixelRatio.current ?? 1))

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
    <OverlayToggle
        label="Territory"
        pressed={session.showTerritory}
        onToggle={() => session.toggleTerritory()}
    >
        <!-- Two regions of squares, one tinted. -->
        <svg viewBox="0 0 18 14" width="18" height="14" aria-hidden="true">
            <rect x="1" y="1" width="7" height="12" rx="1.2" fill="currentColor" opacity="0.45"
            ></rect>
            <rect x="10" y="1" width="7" height="12" rx="1.2" class="line"></rect>
        </svg>
    </OverlayToggle>
    <OverlayToggle
        glyph="9"
        label="Room badges"
        pressed={session.showRoom}
        onToggle={() => session.toggleRoom()}
    />
    <OverlayToggle
        label="Red dust"
        pressed={session.redDust}
        onToggle={() => session.toggleRedDust()}
    >
        <!-- A struck square: a crater cracked across, dusted at its point. -->
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
            <circle cx="8" cy="8" r="6" class="line"></circle>
            <path d="M8 2 L8 5 M13.2 5 L10.6 6.5 M13.2 11 L10.6 9.5 M2.8 11 L5.4 9.5" class="line"
            ></path>
            <circle cx="8" cy="8" r="2.6" fill="currentColor"></circle>
        </svg>
    </OverlayToggle>
    <OverlayToggle
        label="Turn board"
        pressed={session.quarterTurns !== 0}
        onToggle={() => session.turnBoard()}
    >
        <!-- A quarter turn round. -->
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
            <path d="M13 8 A5 5 0 1 1 8 3 L11 3" class="line"></path>
            <path d="M9.5 1 L11.6 3 L9.5 5" class="line"></path>
        </svg>
    </OverlayToggle>
    <OverlayToggle
        label="Flat board"
        pressed={session.flatBoard}
        onToggle={() => session.toggleFlatBoard()}
    >
        <!-- The board's outline seen from straight above. -->
        <svg viewBox="0 0 16 14" width="16" height="14" aria-hidden="true">
            <rect x="1.5" y="1.5" width="13" height="11" rx="1" class="line"></rect>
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

<div class="amazons-table">
    <DefaultTableLayout bind:sideFolded={() => sideFolded, foldSide}>
        {#snippet mobileControlsContent()}
            <!-- Faded controls in a colour that still shows on the panels. -->
            <HistoryControls
                enabledColor="text-(--amazons-ink)"
                disabledColor="text-(--amazons-control-off)"
                borderClass="border-b border-(--amazons-panel-edge)"
                bgClass="bg-(--amazons-panel) shadow-(--amazons-panel-shadow)"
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
                    borderClass="rounded-lg border border-(--amazons-panel-edge)"
                    bgClass="rounded-lg bg-(--amazons-panel) shadow-(--amazons-panel-shadow)"
                />
            </div>
            <DefaultTabs
                bind:selectedTab={sideTab}
                activeTabClass="py-1 px-3 max-sm:[&_svg]:hidden bg-(--amazons-panel) shadow-(--amazons-panel-shadow) border-2 border-transparent rounded-lg text-(--amazons-ink)"
                inactiveTabClass="text-(--amazons-table-ink) py-1 px-3 max-sm:[&_svg]:hidden rounded-lg border-2 border-transparent hover:border-[rgb(230_225_200/0.3)]"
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
                        bgColor="bg-(--amazons-panel) shadow-(--amazons-panel-shadow)"
                        inputBgColor="bg-(--amazons-panel-inset)"
                        inputBorderColor="border-(--amazons-panel-rule)"
                        borderColor="border-(--amazons-panel-edge)"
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
    .amazons-table {
        position: relative;
        isolation: isolate;
        background: var(--amazons-table);
        touch-action: manipulation;
        color: var(--amazons-table-ink);
    }

    /* DefaultTableLayout leaves a tenth of a phone screen showing the sidebar's edge.
       The history controls sit above the table there, so the board takes all but a
       sliver of the narrower player cards; the tabs drop their icons to fit. */
    @media (width < 40rem) {
        .amazons-table :global(.game-column.game-column) {
            min-width: calc(100vw - 20px);
        }

        .amazons-table :global(div:has(+ .game-column)) {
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

        .amazons-table :global(.scaling-surface) {
            padding-right: calc(min(250px, 36vw) + 16px) !important;
        }
    }

    .fullscreen-backdrop {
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

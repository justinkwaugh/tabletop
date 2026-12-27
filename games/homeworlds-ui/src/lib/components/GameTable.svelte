<script lang="ts">
    import { untrack } from 'svelte'
    import type { Attachment } from 'svelte/attachments'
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
    import type { HomeworldsGameState, HydratedHomeworldsGameState } from '@tabletop/homeworlds'
    import History from '$lib/components/History.svelte'
    import PlayersPanel from '$lib/components/PlayersPanel.svelte'
    import Board from '$lib/components/Board.svelte'
    import Header from '$lib/components/Header.svelte'
    import ActionPanel from '$lib/components/ActionPanel.svelte'
    import OverlayToggle from '$lib/components/OverlayToggle.svelte'
    import PlayerStrip from '$lib/components/PlayerStrip.svelte'
    import SideRail from '$lib/components/SideRail.svelte'
    import { HomeworldsGameSession } from '$lib/model/session.svelte.js'
    import { getGameSession, setGameSession } from '$lib/model/sessionContext.svelte.js'
    import { fetchAllLooks } from '$lib/board/lookImages.js'
    import starsNear from '$lib/images/stars-near.webp'
    import starsFar from '$lib/images/stars-far.webp'

    let {
        gameSession
    }: { gameSession: GameSession<HomeworldsGameState, HydratedHomeworldsGameState> } = $props()
    // The table keeps the session it is mounted with: another game mounts another table.
    const mounted = untrack(() => gameSession)
    assert(mounted instanceof HomeworldsGameSession, 'Homeworlds needs its own game session')
    setGameSession(mounted)

    // Below 40rem DefaultTableLayout lies its columns side by side past the screen's edge. Only
    // upright does the game column show the small player cards: held sideways, however narrow,
    // the board keeps the height.
    const uprightPhone = new MediaQuery('(width < 40rem) and (orientation: portrait)')

    // On a phone held sideways the side column folds to a rail, so the board has the width; a
    // fold or unfold the player makes holds until the phone turns.
    const sideways = new MediaQuery('(max-height: 520px) and (orientation: landscape)')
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

    // The Bank takes the corner that lets the board fill the box it is drawn in, so the session
    // hears the box's shape as it changes: a phone turning, the page resizing, full screen.
    const session = getGameSession()
    // Every look ahead of need, once the table is drawn, so those on show are asked for first.
    const preload: Attachment = () => fetchAllLooks(untrack(() => session.view))

    // The stars' tiles by their bundled URLs: a path in the stylesheet would be read against the
    // site's page rather than the game's files.
    const starfield = `url('${starsNear}') 0 0 / 331px 331px, url('${starsFar}') 0 0 / 211px 211px`
    function watchBox(viewport: HTMLElement): Attachment<HTMLElement> {
        return () => {
            const observer = new ResizeObserver(() =>
                session.setBoardBox(viewport.clientWidth, viewport.clientHeight)
            )
            observer.observe(viewport)
            return () => observer.disconnect()
        }
    }
</script>

<!-- As Sol's: the status over a rule, and the prompt right on the table, no card around it. -->
{#snippet turnControls()}
    <Header />
    <ActionPanel />
{/snippet}

<div class="hw-table" style:--starfield={starfield} {@attach preload} bind:this={table}>
    <DefaultTableLayout
        bind:sideFolded={() => sideFolded, foldSide}
        phoneColumns={{ sidePeekVw: 0, paged: true, sideWidth: '90vw' }}
    >
        {#snippet mobileControlsContent()}
            <!-- Faded controls in a colour that still shows on the panels. -->
            <HistoryControls
                enabledColor="text-(--hw-ink)"
                disabledColor="text-(--hw-control-off)"
                borderClass="border-b border-(--hw-panel-edge)"
                bgClass="bg-(--hw-panel) shadow-(--hw-panel-shadow)"
            />
        {/snippet}
        {#snippet foldedSideContent()}
            <SideRail onopen={openSideAt} />
        {/snippet}
        {#snippet sideContent()}
            <div class="max-sm:hidden">
                <HistoryControls
                    enabledColor="text-(--hw-ink)"
                    disabledColor="text-(--hw-control-off)"
                    borderClass="rounded-lg border border-(--hw-panel-edge)"
                    bgClass="rounded-lg bg-(--hw-panel) shadow-(--hw-panel-shadow)"
                />
            </div>
            <DefaultTabs
                bind:selectedTab={sideTab}
                activeTabClass="py-1 px-3 max-sm:[&_svg]:hidden bg-(--hw-panel) shadow-(--hw-panel-shadow) ring-1 ring-(--hw-panel-edge) border-2 border-transparent rounded-lg text-(--hw-ink)"
                inactiveTabClass="text-(--hw-table-ink) py-1 px-3 max-sm:[&_svg]:hidden rounded-lg border-2 border-transparent hover:border-[rgb(236_230_211/0.25)]"
            >
                {#snippet playersPanel()}
                    <PlayersPanel />
                {/snippet}
                {#snippet history()}
                    <History />
                {/snippet}
                {#snippet chat()}
                    <GameChat
                        timeColor="text-(--hw-ink-quiet)"
                        messageTextColor="text-(--hw-ink)"
                        composerTextColor="text-(--hw-ink)"
                        messageHoverColor="hover:bg-(--hw-panel-hover)"
                        bgColor="bg-(--hw-panel) shadow-(--hw-panel-shadow)"
                        inputBgColor="bg-(--hw-panel-inset)"
                        inputBorderColor="border-(--hw-panel-rule)"
                        borderColor="border-(--hw-panel-edge)"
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
            <div class="grow-0 overflow-hidden pt-2" style="flex:1; min-height: 40dvh;">
                <ScalingWrapper
                    justify="center"
                    controls="bottom-right"
                    maxScale={3}
                    maxFitScale={2}
                    renderAtViewScale
                    expandable
                >
                    <Board {expanded} />
                    {#snippet overlay(viewport)}
                        <!-- Right-aligned rows no wider than the zoom controls below, so they take
                             no more of the board's width; the far side last, by the zoom. -->
                        <div
                            class="board-toggles pointer-events-none absolute right-0 bottom-11 z-10"
                            {@attach watchBox(viewport)}
                        >
                            <OverlayToggle
                                label="Top-down view"
                                title={session.topDownView
                                    ? 'Show tilted view'
                                    : 'Show top-down view'}
                                pressed={session.topDownView}
                                onToggle={() => session.toggleTopDownView()}
                            >
                                <!-- A pyramid seen from straight above: a square crossed corner to corner. -->
                                <svg
                                    viewBox="0 0 16 16"
                                    width="16"
                                    height="16"
                                    fill="none"
                                    stroke="currentColor"
                                    stroke-width="1.4"
                                    stroke-linejoin="round"
                                    aria-hidden="true"
                                >
                                    <path d="M2 2 H14 V14 H2 Z M2 2 L14 14 M14 2 L2 14"></path>
                                </svg>
                            </OverlayToggle>
                            <!-- The map's line laid an eighth of a turn flatter, named by its angle as PÜNCT's 90°. -->
                            <OverlayToggle
                                label="Map turned 45°"
                                pressed={session.wideMap}
                                onToggle={() => session.toggleWideMap()}>45°</OverlayToggle
                            >
                            <!-- Half a turn round, to sit on the other player's side. -->
                            <OverlayToggle
                                label="Far side"
                                pressed={session.turned}
                                onToggle={() => session.toggleTurned()}
                            >
                                <svg
                                    viewBox="-8 -8 16 16"
                                    width="16"
                                    height="16"
                                    fill="none"
                                    stroke="currentColor"
                                    stroke-width="1.4"
                                    stroke-linecap="round"
                                    stroke-linejoin="round"
                                    aria-hidden="true"
                                >
                                    <path
                                        d="M -5.5 -1 A 5.5 5.5 0 0 1 4.5 -3.2 M 2 -5 L 4.8 -3 L 2.2 -0.8 M 5.5 1 A 5.5 5.5 0 0 1 -4.5 3.2 M -2 5 L -4.8 3 L -2.2 0.8"
                                    ></path>
                                </svg>
                            </OverlayToggle>
                        </div>
                    {/snippet}
                    {#snippet toolbar()}
                        <!-- Full screen is a modal dialog, so the turn controls must come inside it. -->
                        <div {@attach watchExpansion}>
                            {#if expanded}
                                <!-- The dialog paints its own dim backdrop, so full screen redraws the table behind the board. -->
                                <div
                                    class="fullscreen-backdrop"
                                    style:--starfield={starfield}
                                    aria-hidden="true"
                                ></div>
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
    /* Fine stars (pre-rendered tiles, scripts/generate-stars.mjs) over faint nebulae, still behind
       the map as it pans and zooms, on the page and behind the full-screen board alike. */
    .hw-table,
    .fullscreen-backdrop {
        background:
            var(--starfield),
            radial-gradient(ellipse 70% 45% at 18% 82%, rgb(122 58 170 / 0.21), transparent 70%),
            radial-gradient(ellipse 60% 40% at 86% 18%, rgb(46 92 170 / 0.17), transparent 70%),
            radial-gradient(ellipse 45% 30% at 60% 55%, rgb(190 70 140 / 0.07), transparent 70%),
            var(--hw-table);
    }

    .hw-table {
        position: relative;
        isolation: isolate;
        touch-action: manipulation;
        color: var(--hw-table-ink);
    }

    /* Two to a row, filled from the bottom right: the top row holds only the top-down chip, so the
       tilted map's far corner keeps the room above the other two. */
    .board-toggles {
        display: grid;
        grid-template-columns: auto auto;
        justify-items: end;
        gap: 6px;
    }

    .board-toggles > :global(:first-child) {
        grid-column: 2;
    }

    /* The grid's top-left cell is empty: only the chips take taps, the rest reaching the board. */
    .board-toggles > :global(*) {
        pointer-events: auto;
    }

    .fullscreen-backdrop {
        position: fixed;
        inset: 0;
        z-index: -2;
        pointer-events: none;
    }

    .fullscreen-controls {
        padding-bottom: 8px;
    }
</style>

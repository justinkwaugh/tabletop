<script lang="ts">
    import type { Attachment } from 'svelte/attachments'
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
    import type { HydratedTakGameState, TakGameState } from '@tabletop/tak'
    import History from '$lib/components/History.svelte'
    import PlayersPanel from '$lib/components/PlayersPanel.svelte'
    import Board from '$lib/components/Board.svelte'
    import Header from '$lib/components/Header.svelte'
    import ActionPanel from '$lib/components/ActionPanel.svelte'
    import OverlayToggle from '$lib/components/OverlayToggle.svelte'
    import PlayerStrip from '$lib/components/PlayerStrip.svelte'
    import SideRail from '$lib/components/SideRail.svelte'
    import ViewMenu from '$lib/components/ViewMenu.svelte'
    import CardoBold from '$lib/fonts/Cardo-700.woff2'
    import { changeView, prepareViewChange, type ViewChange } from '$lib/board/viewChange.js'
    import { viewFor } from '$lib/board/geometry.js'
    import { emptyCells, placeToggles } from '$lib/board/toggleLayout.js'
    import { TakGameSession } from '$lib/model/session.svelte.js'
    import { getGameSession, setGameSession } from '$lib/model/sessionContext.svelte.js'

    let { gameSession }: { gameSession: GameSession<TakGameState, HydratedTakGameState> } = $props()
    assert(gameSession instanceof TakGameSession, 'Tak needs its own game session')
    setGameSession(gameSession)
    const session = getGameSession()

    const prepare = (to: ViewChange) => prepareViewChange(session, to)
    const change = (to: ViewChange) => changeView(session, to)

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

    let wrapper: ScalingWrapper | undefined = $state()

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

    // Where the view toggles stand: in the corner, or, where they would cover the board or its
    // labels there, in a row along the bottom or two columns at the right, with room kept for them
    // if they need it. Measured round the surface, which the room kept doesn't change.
    const MAX_FIT = 1.6
    let surfaceSize = $state({ width: 0, height: 0 })
    const measureSurface: Attachment<HTMLElement> = (node) => {
        const surface = node.closest('.scaling-surface')
        if (!surface) return
        const observer = new ResizeObserver(([entry]) => {
            const box = entry.borderBoxSize[0]
            surfaceSize = { width: box.inlineSize, height: box.blockSize }
        })
        observer.observe(surface, { box: 'border-box' })
        return () => observer.disconnect()
    }
    // Full screen pads the surface 8px all round.
    const surfacePad = $derived(expanded ? 8 : 0)
    // Placed for the frame before any tall stack raises it, which is rare.
    const togglePlace = $derived.by(() => {
        const view = viewFor(
            session.gameState.board.size,
            session.topDownView,
            session.turns,
            session.diagonal,
            session.showCoordinates,
            session.onPoints
        )
        const surface = {
            width: surfaceSize.width - 2 * surfacePad,
            height: surfaceSize.height - 2 * surfacePad,
            centred: expanded
        }
        return placeToggles(surface, view.frame, view.outline(), MAX_FIT)
    })
</script>

<!-- Upright, the turn row runs over the prompt above the board; on a phone held sideways both
     stand to the right of the board with the view toggles under them, so the board takes the
     column's full height. Only on phones: desktops keep them above the board. -->
{#snippet turnControls()}
    {#if !sideways.current}
        <Header />
        <div class="action-card tak-frame">
            <div class="tak-parchment"><ActionPanel /></div>
        </div>
    {/if}
{/snippet}

{#snippet toggles()}
    <ViewMenu />
    <OverlayToggle
        label="Top-down view"
        title={session.topDownView ? 'Show tilted view' : 'Show top-down view'}
        pressed={session.topDownView}
        onPrepare={() => prepare('topDownView')}
        onToggle={() => change('topDownView')}
    >
        <!-- The board seen straight down: a square grid. -->
        <svg width="16" height="16" viewBox="-8 -8 16 16" aria-hidden="true">
            <path
                d="M -6 -6 H 6 V 6 H -6 Z M -2 -6 V 6 M 2 -6 V 6 M -6 -2 H 6 M -6 2 H 6"
                class="line thin"
            ></path>
        </svg>
    </OverlayToggle>
    <OverlayToggle
        label="Corner on"
        pressed={session.diagonal}
        onPrepare={() => prepare('diagonal')}
        onToggle={() => change('diagonal')}
    >
        <!-- The board turned an eighth: a diamond. -->
        <svg width="16" height="16" viewBox="-8 -8 16 16" aria-hidden="true">
            <path
                d="M 0 -6.5 L 6.5 0 L 0 6.5 L -6.5 0 Z M -3.25 -3.25 L 3.25 3.25"
                class="line thin"
            ></path>
        </svg>
    </OverlayToggle>
    <!-- The two turns stay side by side wherever the toggles wrap. -->
    <div class="turns">
        <OverlayToggle
            label="Turn anticlockwise"
            onPrepare={() => prepare(1)}
            onToggle={() => change(1)}
        >
            <!-- The board's square, an arrow running round its corner to the left. -->
            <svg width="16" height="16" viewBox="-8 -8 16 16" aria-hidden="true">
                <path
                    d="M 5.33 -2 V -3.33 A 1.33 1.33 0 0 0 4 -4.67 H 0 M 2 -6.67 L 0 -4.67 L 2 -2.67 M 5.33 0.67 V 4 A 1.33 1.33 0 0 1 4 5.33 H -4 A 1.33 1.33 0 0 1 -5.33 4 V -3.33 A 1.33 1.33 0 0 1 -4 -4.67 H -2.67"
                    class="line"
                ></path>
            </svg>
        </OverlayToggle>
        <OverlayToggle
            label="Turn clockwise"
            onPrepare={() => prepare(-1)}
            onToggle={() => change(-1)}
        >
            <svg width="16" height="16" viewBox="-8 -8 16 16" aria-hidden="true">
                <path
                    d="M -5.33 -2 V -3.33 A 1.33 1.33 0 0 1 -4 -4.67 H 0 M -2 -6.67 L 0 -4.67 L -2 -2.67 M -5.33 0.67 V 4 A 1.33 1.33 0 0 0 -4 5.33 H 4 A 1.33 1.33 0 0 0 5.33 4 V -3.33 A 1.33 1.33 0 0 0 4 -4.67 H 2.67"
                    class="line"
                ></path>
            </svg>
        </OverlayToggle>
    </div>
{/snippet}

{#snippet beside()}
    <div class="beside-header">
        <Header />
    </div>
    <div class="action-card tak-frame">
        <div class="tak-parchment"><ActionPanel /></div>
    </div>
    <div class="side-toggles grid justify-center gap-1">
        {@render toggles()}
    </div>
{/snippet}

<!-- The box's serif (Cardo, SIL OFL): its bold only, for the cards and the prompt. -->
<CustomFont fontFamily="Tak Serif" url={CardoBold} format="woff2" fontWeight="700" />

<div class="tak-table" bind:this={table}>
    <DefaultTableLayout
        bind:sideFolded={() => sideFolded, foldSide}
        phoneColumns={{ sidePeekVw: 0, paged: true, sideWidth: '90vw' }}
    >
        {#snippet mobileControlsContent()}
            <!-- Faded controls in a colour that still shows on the panels. -->
            <HistoryControls
                enabledColor="text-(--tak-ink)"
                disabledColor="text-(--tak-control-off)"
                borderClass="border-b border-(--tak-panel-edge)"
                bgClass="bg-(--tak-panel) shadow-(--tak-panel-shadow)"
            />
        {/snippet}
        {#snippet foldedSideContent()}
            <SideRail onopen={openSideAt} />
        {/snippet}
        {#snippet sideContent()}
            <div class="max-sm:hidden">
                <HistoryControls
                    enabledColor="text-(--tak-ink)"
                    disabledColor="text-(--tak-control-off)"
                    borderClass="rounded-lg border border-(--tak-panel-edge)"
                    bgClass="rounded-lg bg-(--tak-panel) shadow-(--tak-panel-shadow)"
                />
            </div>
            <DefaultTabs
                bind:selectedTab={sideTab}
                activeTabClass="py-1 px-3 max-sm:[&_svg]:hidden bg-(--tak-panel) shadow-(--tak-panel-shadow) border-2 border-transparent rounded-lg text-(--tak-ink)"
                inactiveTabClass="text-(--tak-table-ink) py-1 px-3 max-sm:[&_svg]:hidden rounded-lg border-2 border-transparent hover:border-[rgb(255_255_255/0.5)]"
            >
                {#snippet playersPanel()}
                    <PlayersPanel />
                {/snippet}
                {#snippet history()}
                    <History />
                {/snippet}
                {#snippet chat()}
                    <GameChat
                        timeColor="text-(--tak-ink-quiet)"
                        messageTextColor="text-(--tak-ink)"
                        composerTextColor="text-(--tak-ink)"
                        messageHoverColor="hover:bg-(--tak-panel-hover)"
                        bgColor="bg-(--tak-panel) shadow-(--tak-panel-shadow)"
                        inputBgColor="bg-(--tak-panel-inset)"
                        inputBorderColor="border-(--tak-panel-rule)"
                        borderColor="border-(--tak-panel-edge)"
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
            <div
                class={[
                    'board-side grow-0 overflow-hidden pt-2',
                    !sideways.current && 'toggle-room'
                ]}
                style:--room-bottom="{surfacePad + togglePlace.padBottom}px"
                style:--room-right="{surfacePad + togglePlace.padRight}px"
            >
                <ScalingWrapper
                    bind:this={wrapper}
                    justify={sideways.current ? 'right' : 'center'}
                    controls="bottom-left"
                    maxScale={4}
                    maxFitScale={MAX_FIT}
                    renderAtViewScale
                    expandable
                >
                    <Board viewScale={wrapper?.viewScale()} />
                    {#snippet overlay()}
                        {#if sideways.current}
                            <!-- In the room kept clear to the right of the board; the overlay
                                 shows in full screen too. -->
                            <div class="beside pointer-events-auto absolute top-0 bottom-0 z-10">
                                {@render beside()}
                            </div>
                        {:else}
                            <!-- In the bottom-right corner, clear of the zoom controls, reaching down
                                 or right into the room kept for them. -->
                            <div
                                {@attach measureSurface}
                                class={[
                                    'pointer-events-none absolute z-10 grid gap-1.5',
                                    togglePlace.columns === 1 && 'single',
                                    'offset'
                                ]}
                                style:--first-column={emptyCells(togglePlace.columns) + 1}
                                style:right="{12 - togglePlace.padRight}px"
                                style:bottom="{8 - togglePlace.padBottom}px"
                                style:grid-template-columns="repeat({togglePlace.columns}, auto)"
                            >
                                {@render toggles()}
                            </div>
                        {/if}
                    {/snippet}
                    {#snippet toolbar()}
                        <!-- Full screen is a modal dialog, so the turn controls must come inside it. -->
                        <div {@attach watchExpansion}>
                            {#if expanded}
                                <!-- The dialog paints its own dim backdrop, so full screen lays the table again behind the board (tableView.ts). -->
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
    /* The table itself is drawn under the board by the board (tableView.ts), as the columns'
       scroller's background; this shows only past it. */
    .tak-table {
        position: relative;
        isolation: isolate;
        background: var(--tak-table-deep);
        color: var(--tak-table-ink);
    }

    .board-side {
        flex: 1;
        min-height: 40dvh;
    }

    /* On a phone held sideways the board's surface keeps room at its right for the turn row, the
       prompt and the toggles, drawn there from the overlay, compact, and scrolling if a very short
       screen can't hold them. The board stands beside them, leaving the zoom controls room at the
       bottom left. The wrapper sets the surface's padding inline, so this must override it. */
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

    .beside .action-card {
        margin: 0;
    }

    .beside :global(.panel.panel) {
        min-height: 0;
        padding: 4px 8px;
        font-size: 16px;
    }

    .beside :global(.panel.panel.threat) {
        padding-inline-start: 62px;
    }

    .beside :global(.kind.kind) {
        height: 30px;
        min-width: 32px;
    }

    /* The room kept below or to the right of the board for the toggles. The wrapper sets the
       surface's padding inline, so this must override it. */
    .toggle-room :global(.scaling-surface) {
        padding-bottom: var(--room-bottom) !important;
        padding-right: var(--room-right) !important;
    }

    .side-toggles {
        grid-template-columns: repeat(5, auto);
    }

    .turns {
        grid-column: span 2;
        display: flex;
        justify-content: center;
        gap: 0.375rem;
    }

    /* Where the toggles leave cells over, they are the top row's first, so the last row is full
       and the turns end it, side by side. */
    .offset > :global(:first-child) {
        grid-column-start: var(--first-column);
    }

    /* The board may reach into the cells left empty, so only the toggles take a tap. */
    .offset > :global(*) {
        pointer-events: auto;
    }

    .single .turns {
        grid-column: auto;
        flex-direction: column;
    }

    @media (max-height: 520px) and (orientation: landscape) and (pointer: coarse) {
        .board-side {
            min-height: 0;
            padding-top: 0;
        }

        .tak-table :global(.scaling-surface) {
            padding-right: calc(min(250px, 36vw) + 16px) !important;
        }
    }

    .action-card {
        margin: 0 8px;
    }

    @media (max-width: 639px) {
        .action-card {
            margin: 0 4px;
        }
    }

    .fullscreen-backdrop {
        background: var(--tak-table-deep);
        position: fixed;
        inset: 0;
        z-index: -2;
        pointer-events: none;
    }

    /* The shared dialog blurs the page behind it, which the table hides entirely; the blur cost
       WebKit some 35ms a frame of a move. */
    .tak-table :global(dialog:modal) {
        backdrop-filter: none !important;
    }

    .fullscreen-controls {
        padding-bottom: 8px;
    }
</style>

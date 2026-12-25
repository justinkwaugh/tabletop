<script lang="ts">
    import type { Attachment } from 'svelte/attachments'
    import { MediaQuery } from 'svelte/reactivity'
    import { devicePixelRatio } from 'svelte/reactivity/window'
    import {
        CustomFont,
        type DefaultTab,
        DefaultTableLayout,
        DefaultTabs,
        GameChat,
        GameSession,
        HistoryControls,
        ScalingWrapper
    } from '@tabletop/frontend-components'
    import { assert, assertExists } from '@tabletop/common'
    import type { HydratedMexicaGameState, MexicaGameState } from '@tabletop/mexica'
    import AlegreyaSans500 from '$lib/fonts/AlegreyaSans-500.woff2'
    import AlegreyaSans700 from '$lib/fonts/AlegreyaSans-700.woff2'
    import Skranji from '$lib/fonts/Skranji.woff2'
    import History from '$lib/components/History.svelte'
    import PlayersPanel from '$lib/components/PlayersPanel.svelte'
    import PlotStrip from '$lib/components/PlotStrip.svelte'
    import Board from '$lib/components/Board.svelte'
    import SupplyTray from '$lib/components/SupplyTray.svelte'
    import TurnBand from '$lib/components/TurnBand.svelte'
    import MaskIcon from '$lib/components/MaskIcon.svelte'
    import ViewMenu from '$lib/components/ViewMenu.svelte'
    import { setTokenFlights, TokenFlights } from '$lib/animators/tokenFlights.svelte.js'
    import { ScoreTicker, setScoreTicker } from '$lib/animators/scoreTicker.svelte.js'
    import { freeCorner } from '$lib/board/corners.js'
    import { TABLE_PICTURES } from '$lib/board/tablePictures.js'
    import { zoomLimits } from '$lib/board/zoom.js'
    import { BoardSpace } from '$lib/model/boardSpace.svelte.js'
    import { MexicaGameSession } from '$lib/model/session.svelte.js'
    import { getGameSession, setGameSession } from '$lib/model/sessionContext.svelte.js'

    let { gameSession }: { gameSession: GameSession<MexicaGameState, HydratedMexicaGameState> } =
        $props()
    assert(gameSession instanceof MexicaGameSession, 'Mexica needs its own game session')
    setGameSession(gameSession)
    const session = getGameSession()
    const tokenFlights = new TokenFlights(session)
    setTokenFlights(tokenFlights)
    const scoreTicker = new ScoreTicker(session)
    setScoreTicker(scoreTicker)
    const boardSpace = new BoardSpace(session)

    // As DefaultTableLayout, whose columns lie side by side past a phone's edge below this.
    const phone = new MediaQuery('width < 40rem')
    const touchscreen = new MediaQuery('any-pointer: coarse')
    const zoom = $derived(
        zoomLimits(
            devicePixelRatio.current ?? 1,
            touchscreen.current,
            session.view,
            boardSpace.space
        )
    )
    const corner = $derived(freeCorner(session.quarterTurns))

    let scaler: ScalingWrapper | undefined = $state()
    let sideTab: DefaultTab | undefined = $state()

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

    // The columns a phone swipes between.
    let table: HTMLElement | undefined = $state()
    function showPlayers() {
        sideTab = 'players'
        const columns = table?.querySelector('.table-scroller')
        assertExists(columns, 'The table lays its columns out in a scroller')
        columns.scrollTo({ left: 0, behavior: 'smooth' })
    }
</script>

<CustomFont fontFamily="Mexica Skranji" url={Skranji} format="woff2" />
<CustomFont
    fontFamily="Mexica Alegreya Sans"
    url={AlegreyaSans500}
    format="woff2"
    fontWeight="500"
/>
<CustomFont
    fontFamily="Mexica Alegreya Sans"
    url={AlegreyaSans700}
    format="woff2"
    fontWeight="700"
/>

{#snippet historyControls()}
    <HistoryControls
        enabledColor="text-(--mx-on-water)"
        disabledColor="text-(--mx-on-water-off)"
        borderClass=""
    />
{/snippet}

{#snippet turnControls()}
    <div class="turn" {@attach boardSpace.band}>
        <TurnBand wide={boardSpace.wide} phone={phone.current} />
    </div>
{/snippet}

<div class="mx-table" style={TABLE_PICTURES} bind:this={table}>
    <!-- Action tokens flying between the supply on the board and the players' plots. -->
    <div
        class="fliers"
        aria-hidden="true"
        {@attach tokenFlights.attach}
        {@attach scoreTicker.attach}
    >
        {#each tokenFlights.fliers as flier (flier.id)}
            <div class="flier" {@attach tokenFlights.flier(flier.id)}><MaskIcon size={40} /></div>
        {/each}
    </div>
    <DefaultTableLayout
        horizontalPadding={0}
        topPadding={0}
        sideWidth="344px"
        phoneColumns={{ sidePeekVw: 0, paged: true, sideWidth: '90vw' }}
    >
        {#snippet mobileControlsContent()}
            {@render historyControls()}
        {/snippet}
        {#snippet sideContent()}
            <div class="max-sm:hidden">
                {@render historyControls()}
            </div>
            <DefaultTabs
                bind:selectedTab={sideTab}
                fontClass="font-(family-name:--mx-display) text-[17px] leading-tight"
                contentClass="p-0 mt-0 h-full overflow-auto bg-transparent dark:bg-transparent -ml-3 -mr-1.5"
                activeTabClass="py-1.5 px-3 [&_svg]:hidden rounded-md text-(--mx-ink) bg-(--mx-plaster) shadow-[0_3px_0_var(--mx-brick)]"
                inactiveTabClass="py-1.5 px-3 [&_svg]:hidden rounded-md text-(--mx-on-water) hover:bg-white/10"
            >
                {#snippet playersPanel()}
                    <PlayersPanel />
                {/snippet}
                {#snippet history()}
                    <div class="tablet"><History /></div>
                {/snippet}
                {#snippet chat()}
                    <div class="tablet">
                        <GameChat
                            timeColor="text-(--mx-ink-quiet)"
                            messageTextColor="text-(--mx-ink)"
                            composerTextColor="text-(--mx-ink)"
                            messageHoverColor="hover:bg-(--mx-panel-hover)"
                            bgColor="bg-(--mx-plaster) bg-(image:--mx-plaster-image) bg-size-[320px]"
                            inputBgColor="bg-(--mx-panel-inset)"
                            inputBorderColor="border-(--mx-panel-rule)"
                            borderColor="border-[5px] border-(--mx-brick)"
                        />
                    </div>
                {/snippet}
            </DefaultTabs>
        {/snippet}
        {#snippet gameContent()}
            {#if phone.current}
                <div class="shrink-0"><PlotStrip onopen={showPlayers} /></div>
            {/if}
            <!-- One band at a time: the lists its buttons open are shown once for the session. -->
            {#if !expanded}{@render turnControls()}{/if}
            <div
                class="lake {corner}"
                class:cramped={!boardSpace.wide}
                style:--clear-left="{boardSpace.space?.left ?? 0}px"
                style:--clear-top="{boardSpace.space?.top ?? 0}px"
                style:--clear-right="{boardSpace.space?.right ?? 0}px"
                style:--clear-bottom="{boardSpace.space?.bottom ?? 0}px"
            >
                <ScalingWrapper
                    bind:this={scaler}
                    justify="center"
                    controls="top-left"
                    maxScale={zoom.maxScale}
                    maxFitScale={zoom.maxFitScale}
                    renderAtViewScale
                    expandable
                >
                    <Board space={boardSpace.space} maxFitScale={zoom.maxFitScale} />
                    {#snippet overlay()}
                        <div class="surface" {@attach boardSpace.surface}></div>
                        {#if !boardSpace.wide && !session.over}
                            <div class="dock" {@attach boardSpace.dock}><SupplyTray dock /></div>
                        {/if}
                        <ViewMenu
                            {corner}
                            onfullscreen={boardSpace.wide
                                ? undefined
                                : () => scaler?.toggleExpanded()}
                        />
                    {/snippet}
                    {#snippet toolbar()}
                        <!-- Full screen is a modal dialog, so the turn controls must come inside it. -->
                        <div {@attach watchExpansion}>
                            {#if expanded}
                                <!-- Laid over the board, so its lake runs on under the band as it does on the page. -->
                                <div class="over">{@render turnControls()}</div>
                            {/if}
                        </div>
                    {/snippet}
                </ScalingWrapper>
                {#if !phone.current}<div class="depths" aria-hidden="true"></div>{/if}
            </div>
        {/snippet}
    </DefaultTableLayout>
</div>

<style>
    /* The lake lies under everything: the board's own water fills the column of the game, and
       beside and above it, on a phone, the same water a little deeper. */
    .mx-table {
        position: relative;
        isolation: isolate;
        font-family: var(--mx-body);
        font-weight: 500;
        font-variant-numeric: lining-nums;
        color: var(--mx-on-water);
        background:
            linear-gradient(rgb(3 38 60 / 0.34), rgb(3 38 60 / 0.34)),
            var(--mx-water) var(--mx-lake-image) center / cover;
        touch-action: manipulation;
    }

    .fliers {
        position: fixed;
        inset: 0;
        z-index: 40;
        pointer-events: none;
        overflow: hidden;
    }

    .flier {
        position: absolute;
        left: 0;
        top: 0;
        transform-origin: 0 0;
        will-change: transform;
    }

    .flier :global(svg) {
        width: 100%;
        height: 100%;
    }

    .turn {
        position: relative;
        z-index: 2;
        flex-shrink: 0;
    }

    .lake {
        position: relative;
        flex: 1;
        min-height: 0;
    }

    /* The history and chat, written on plastered stone. */
    .tablet {
        height: 100%;
        padding: 10px 12px 8px 18px;
    }

    .surface {
        position: absolute;
        inset: 0;
        pointer-events: none;
    }

    /* As wide as the turn's band. */
    .dock {
        position: absolute;
        inset: auto calc(var(--clear-right) - 4px) 0 calc(var(--clear-left) - 4px);
        container-type: inline-size;
    }

    .over {
        position: absolute;
        inset: 0 0 auto;
        z-index: 2;
    }

    /* The board's own water runs to every edge in full screen too. */
    .lake :global(dialog .scaling-surface) {
        padding: 0 !important;
    }

    /* From here on the lake fills the window, the side column and the turn's band lying on it. */
    @media (width >= 40rem) {
        .lake {
            position: absolute;
            inset: 0;
            z-index: 0;
        }

        .turn {
            padding: 20px 0 0 8px;
        }

        .dock {
            left: calc(var(--clear-left) + 4px);
        }

        .mx-table :global(.side-column),
        .mx-table :global(.debug-column) {
            position: relative;
            z-index: 1;
        }

        .mx-table :global(.side-column) {
            padding: 8px 6px 0 12px;
        }

        /* Deeper water under the side column, so what is written on it reads. */
        .depths {
            position: absolute;
            inset: 0 auto 0 0;
            width: 400px;
            background: linear-gradient(90deg, rgb(3 38 60 / 0.62), rgb(3 38 60 / 0));
            pointer-events: none;
        }
    }

    /* A phone held sideways. */
    @media (width >= 40rem) and (height < 30rem) {
        .turn {
            padding-top: 4px;
        }
    }

    /* A phone: the columns fill what the history controls above them leave, to every edge. */
    @media (width < 40rem) {
        .mx-table :global(.table-scroller) {
            flex: 1;
            min-height: 0;
        }

        .mx-table :global(.table-scroller > div) {
            padding: 0;
        }

        .mx-table :global(.game-column.game-column),
        .mx-table :global(.side-column.side-column) {
            height: 100%;
        }

        .mx-table :global(.side-column) {
            padding: 8px 6px 0 12px;
        }
    }

    /* The board's own zoom and full-screen controls, the view menu beside them, at the board's free
       corner; where that corner is small, the menu alone. */
    .lake {
        --zoom-height: 41px;
    }

    .lake.cramped {
        --zoom-height: 0px;
    }

    .lake :global(div:has(> button[aria-label='Zoom in'])) {
        inset: auto;
        margin: 0;
        height: 36px;
        padding: 0 8px;
        border: 0;
        border-radius: 7px;
        background: var(--mx-water-deep);
    }

    .lake.cramped :global(div:has(> button[aria-label='Zoom in'])) {
        display: none;
    }

    .lake :global(div:has(> button[aria-label='Zoom in']) svg.text-gray-300) {
        color: var(--mx-on-water);
    }

    .lake :global(div:has(> button[aria-label='Zoom in']) svg.text-gray-700) {
        color: var(--mx-on-water-off);
    }

    .top-left :global(:is(.view-menu, div:has(> button[aria-label='Zoom in']))),
    .bottom-left :global(:is(.view-menu, div:has(> button[aria-label='Zoom in']))) {
        left: calc(var(--clear-left) + 6px);
    }

    .top-right :global(:is(.view-menu, div:has(> button[aria-label='Zoom in']))),
    .bottom-right :global(:is(.view-menu, div:has(> button[aria-label='Zoom in']))) {
        right: calc(var(--clear-right) + 6px);
    }

    .top-left :global(div:has(> button[aria-label='Zoom in'])),
    .top-right :global(div:has(> button[aria-label='Zoom in'])) {
        top: calc(var(--clear-top) - 2px);
    }

    .top-left :global(.view-menu),
    .top-right :global(.view-menu) {
        top: calc(var(--clear-top) - 2px + var(--zoom-height));
    }

    .bottom-left :global(div:has(> button[aria-label='Zoom in'])),
    .bottom-right :global(div:has(> button[aria-label='Zoom in'])) {
        bottom: calc(var(--clear-bottom) + 4px);
    }

    .bottom-left :global(.view-menu),
    .bottom-right :global(.view-menu) {
        bottom: calc(var(--clear-bottom) + 4px + var(--zoom-height));
    }
</style>

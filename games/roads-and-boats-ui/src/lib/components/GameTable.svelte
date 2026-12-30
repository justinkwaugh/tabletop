<script lang="ts">
    import { untrack } from 'svelte'
    import {
        CustomFont,
        DefaultTableLayout,
        DefaultTabs,
        GameChat,
        HistoryControls,
        type DefaultTab,
        type GameSession
    } from '@tabletop/frontend-components'
    import { assert } from '@tabletop/common'
    import type {
        HydratedRoadsAndBoatsGameState,
        RoadsAndBoatsProjectedState
    } from '@tabletop/roads-and-boats'
    import AlegreyaSans500 from '$lib/fonts/AlegreyaSans-500.woff2'
    import AlegreyaSans700 from '$lib/fonts/AlegreyaSans-700.woff2'
    import AlegreyaSans800 from '$lib/fonts/AlegreyaSans-800.woff2'
    import Londrina900 from '$lib/fonts/Londrina-900.woff2'
    import cardboard from '$lib/images/cardboard.webp'
    import { RoadsAndBoatsGameSession } from '$lib/model/session.svelte.js'
    import { getGameSession, setGameSession } from '$lib/model/sessionContext.svelte.js'
    import PlayerAid from './aid/PlayerAid.svelte'
    import Desk from './desk/Desk.svelte'
    import Slips from './desk/Slips.svelte'
    import Foot from './foot/Foot.svelte'
    import Head from './head/Head.svelte'
    import Steps from './head/Steps.svelte'
    import History from './history/History.svelte'
    import MomentSheet from './history/MomentSheet.svelte'
    import MapStage from './MapStage.svelte'
    import PlayersPanel from './PlayersPanel.svelte'
    import SideRail from './SideRail.svelte'
    import WonderBoard from './WonderBoard.svelte'

    let {
        gameSession
    }: { gameSession: GameSession<RoadsAndBoatsProjectedState, HydratedRoadsAndBoatsGameState> } =
        $props()
    setGameSession(
        untrack(() => {
            assert(
                gameSession instanceof RoadsAndBoatsGameSession,
                'Roads & Boats needs its own game session'
            )
            return gameSession
        })
    )
    const session = getGameSession()

    let sideTab: DefaultTab | undefined = $state()

    // On a phone held sideways the side column folds away, until the player opens it.
    let choice: { sideways: boolean; folded: boolean } | undefined = $state()
    const isFolded = $derived(
        choice?.sideways === session.sideways ? choice.folded : session.sideways
    )

    function fold(folded: boolean) {
        choice = { sideways: session.sideways, folded }
    }

    function openSideAt(tab: DefaultTab) {
        sideTab = tab
        fold(false)
    }
</script>

<CustomFont fontFamily="Roads Londrina" url={Londrina900} format="woff2" fontWeight="900" />
<CustomFont
    fontFamily="Roads Alegreya Sans"
    url={AlegreyaSans500}
    format="woff2"
    fontWeight="500"
/>
<CustomFont
    fontFamily="Roads Alegreya Sans"
    url={AlegreyaSans700}
    format="woff2"
    fontWeight="700"
/>
<CustomFont
    fontFamily="Roads Alegreya Sans"
    url={AlegreyaSans800}
    format="woff2"
    fontWeight="800"
/>

{#snippet head()}<Head />{/snippet}
{#snippet foot()}<Foot />{/snippet}
{#snippet column()}
    <aside class="rb-column" class:free={session.mapFills}>
        {#if session.sideways}<Head />{/if}
        <div class="work">
            <Slips />
            <div class="plot"><Desk /></div>
        </div>
        <Foot />
        {#if !session.sideways}<div class="wonder"><WonderBoard /></div>{/if}
    </aside>
{/snippet}

<div class="rb-table" style:--rb-cardboard="#e4d8bf url({cardboard}) 0 0 / 128px 128px">
    <DefaultTableLayout
        horizontalPadding={0}
        topPadding={0}
        sideWidth="300px"
        bind:sideFolded={() => isFolded, fold}
        phoneColumns={{ sidePeekVw: 0, paged: true, sideWidth: '90vw' }}
    >
        {#snippet mobileControlsContent()}<Steps />{/snippet}
        {#snippet foldedSideContent()}<SideRail onopen={openSideAt} />{/snippet}
        {#snippet sideContent()}
            <div class="side">
                <div class="steps">
                    <HistoryControls
                        enabledColor="text-(--rb-ink)"
                        disabledColor="text-(--rb-off)"
                        borderClass=""
                        height="h-[44px]"
                    />
                </div>
                <DefaultTabs
                    bind:selectedTab={sideTab}
                    fontClass="text-[16.5px] font-bold leading-tight"
                    contentClass="p-0 mt-0 h-full overflow-auto rounded-none border-t-[2.5px] border-(--rb-ink) bg-transparent dark:bg-transparent"
                    activeTabClass="py-2 px-3 [&_svg]:hidden text-(--rb-paper) bg-(--rb-ink)"
                    inactiveTabClass="py-2 px-3 [&_svg]:hidden text-(--rb-ink)"
                >
                    {#snippet playersPanel()}<PlayersPanel />{/snippet}
                    {#snippet history()}<History />{/snippet}
                    {#snippet chat()}
                        <GameChat
                            timeColor="text-(--rb-quiet)"
                            messageTextColor="text-(--rb-ink)"
                            composerTextColor="text-(--rb-ink)"
                            messageHoverColor="hover:bg-(--rb-board)"
                            bgColor="bg-(--rb-paper)"
                            inputBgColor="bg-white"
                            inputBorderColor="border-(--rb-off)"
                            borderColor="border-0"
                        />
                    {/snippet}
                </DefaultTabs>
            </div>
        {/snippet}
        {#snippet gameContent()}
            <div
                class="game"
                class:sideways={session.sideways}
                class:strips={session.onStrip}
                bind:clientWidth={null, (width) => session.measure(width ?? undefined)}
            >
                {#if !session.mapFills && !session.sideways}
                    <div class="top">{@render head()}</div>
                {/if}
                <MapStage {head} {foot} {column} />
                {#if !session.mapFills}
                    {#if session.onStrip}<div class="bottom">{@render foot()}</div>
                    {:else}{@render column()}{/if}
                {/if}
                <MomentSheet />
            </div>
        {/snippet}
    </DefaultTableLayout>
    <PlayerAid />
</div>

<style>
    .rb-table {
        --side-fold-tab-color: var(--rb-ink);
        --side-fold-tab-bg: var(--rb-board);
        --side-fold-tab-hover-bg: var(--rb-paper);
        --header-popover-border: 2.5px solid var(--rb-ink);
        --header-popover-radius: 4px;
        --header-popover-surface: var(--rb-paper);
        --header-popover-text: var(--rb-ink);
        --header-popover-dim: var(--rb-quiet);
        --header-popover-rule: var(--rb-board-low);
        --header-popover-hover: var(--rb-board);
        --header-popover-font: var(--rb-body);
        --header-popover-size: 16px;
        --header-popover-heading-font: var(--rb-body);
        --header-popover-heading-size: 18px;
        --header-popover-heading-weight: 800;
        --header-popover-button-padding: 6px 12px;
        --header-popover-button-border: 2px solid var(--rb-ink);
        --header-popover-button-radius: 4px;
        --header-popover-button-surface: var(--rb-paper);
        --header-popover-button-weight: 800;
        --header-popover-solid: var(--rb-ink);
        --header-popover-solid-text: var(--rb-paper);
        font-family: var(--rb-body);
        font-size: 16px;
        font-weight: 500;
        font-variant-numeric: lining-nums;
        color: var(--rb-ink);
        background: var(--rb-night);
        touch-action: manipulation;
    }

    .rb-table :global(:is(.head, .band, .foot, .side)) {
        background: var(--rb-cardboard);
    }

    .game {
        container: game / inline-size;
        display: grid;
        flex: 1;
        grid-template:
            'top top' auto
            'map column' minmax(0, 1fr) / minmax(0, 1fr) clamp(360px, 33%, 400px);
        min-width: 0;
        min-height: 0;
    }

    .top {
        grid-area: top;
    }

    .strips {
        grid-template: 'top' auto 'map' minmax(0, 1fr) 'bottom' auto / minmax(0, 1fr);
    }

    .sideways {
        grid-template: 'map column' minmax(0, 1fr) / minmax(0, 1fr) min(50%, 372px);
    }

    .bottom {
        grid-area: bottom;
        min-width: 0;
    }

    .rb-column {
        container: game / inline-size;
        display: flex;
        flex-direction: column;
        grid-area: column;
        height: 100%;
        min-height: 0;
        border-left: 2.5px solid var(--rb-ink);
        color: var(--rb-ink);
        background: var(--rb-cardboard);
    }

    /* In full screen no grid gives it a width. */
    .rb-column.free {
        width: 380px;
    }

    .sideways .rb-column.free {
        width: min(50vw, 372px);
    }

    /* What others want and the ground under it scroll as one, when they are too tall together. */
    .work {
        display: flex;
        flex: 0 1 auto;
        flex-direction: column;
        height: clamp(360px, 54%, 430px);
        min-height: 0;
        overflow: hidden auto;
        scrollbar-width: none;
    }

    .sideways .work {
        --rb-ground-most: none;
        flex: 1;
        height: auto;
        background: #5e7f8d;
    }

    .plot {
        display: flex;
        flex: 1 0 auto;
        flex-direction: column;
    }

    .plot > :global(*) {
        flex: 1 0 auto;
    }

    /* The ground lies at the foot of the column, and cardboard fills it. */
    .sideways .plot {
        justify-content: flex-end;
    }

    .sideways .plot > :global(:not(.cardboard)) {
        flex: none;
    }

    .sideways .plot > :global(.cardboard) {
        background: var(--rb-cardboard);
    }

    .wonder {
        flex: 1;
        min-height: 0;
        border-top: 2.5px solid var(--rb-ink);
        overflow: hidden;
    }

    /* A low screen: the ground needs the room, and the button on the map shows the wonder. */
    @media (height < 780px) {
        .rb-column:not(.sideways *) .work {
            flex: 1;
            height: auto;
        }

        .wonder {
            display: none;
        }
    }

    .side {
        display: flex;
        flex: 1;
        flex-direction: column;
        height: 100%;
        min-height: 0;
        border-right: 2.5px solid var(--rb-ink);
    }

    .steps {
        flex: none;
        border-bottom: 2.5px solid var(--rb-ink);
    }

    /* The columns reach every edge. */
    .rb-table :global(.table-scroller) {
        flex: 1;
        min-height: 0;
    }

    .rb-table :global(.table-scroller > div) {
        padding: 0;
    }

    .rb-table :global(:is(.game-column.game-column, .side-column.side-column)) {
        height: 100%;
    }

    .rb-table :global(.game-column.game-column) {
        margin: 0;
    }

    /* Under the head and the buttons of the map, where only the map's margin lies. */
    .rb-table :global(.side-fold-tab.side-fold-tab) {
        top: 68px;
        height: 40px;
        border: 2px solid var(--rb-ink);
        border-left: 0;
    }

    @media (width < 40rem) {
        .steps {
            display: none;
        }

        .side {
            padding-top: 5px;
        }
    }

    /* WebKit misdraws a column that stops scrolling, so on touch screens it always can a little. */
    @media (pointer: coarse) {
        .work::after {
            position: relative;
            top: 1px;
            flex: none;
            height: 1px;
            content: '';
        }
    }
</style>

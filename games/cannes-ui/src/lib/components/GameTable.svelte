<script lang="ts">
    import { untrack } from 'svelte'
    import {
        CustomFont,
        DefaultTableLayout,
        DefaultTabs,
        GameChat,
        type DefaultTab,
        type GameSession
    } from '@tabletop/frontend-components'
    import { assert } from '@tabletop/common'
    import type { CannesProjectedState, HydratedCannesGameState } from '@tabletop/cannes'
    import Barlow500 from '$lib/fonts/Barlow-500.woff2'
    import Barlow600 from '$lib/fonts/Barlow-600.woff2'
    import Barlow700 from '$lib/fonts/Barlow-700.woff2'
    import Marker from '$lib/fonts/PermanentMarker.woff2'
    import ShareTech from '$lib/fonts/ShareTechMono.woff2'
    import { CannesGameSession } from '$lib/model/session.svelte.js'
    import { getGameSession, setGameSession } from '$lib/model/sessionContext.svelte.js'
    import PlayerAid from './aid/PlayerAid.svelte'
    import BoxOffice from './desk/BoxOffice.svelte'
    import Desk from './desk/Desk.svelte'
    import Head from './head/Head.svelte'
    import Steps from './head/Steps.svelte'
    import History from './history/History.svelte'
    import FilmEdge from './map/FilmEdge.svelte'
    import MapStage from './map/MapStage.svelte'
    import PlayersPanel from './players/PlayersPanel.svelte'
    import SideRail from './SideRail.svelte'

    let {
        gameSession
    }: { gameSession: GameSession<CannesProjectedState, HydratedCannesGameState> } = $props()
    setGameSession(
        untrack(() => {
            assert(gameSession instanceof CannesGameSession, 'Cannes needs its own game session')
            return gameSession
        })
    )
    const session = getGameSession()

    let sideTab: DefaultTab | undefined = $state()

    let choice: { sideways: boolean; folded: boolean } | undefined = $state()
    const isFolded = $derived(
        choice?.sideways === session.layout.sideways ? choice.folded : session.layout.sideways
    )

    function fold(folded: boolean) {
        choice = { sideways: session.layout.sideways, folded }
    }

    function openSideAt(tab: DefaultTab) {
        sideTab = tab
        fold(false)
    }
</script>

<CustomFont fontFamily="Cannes Barlow" url={Barlow500} format="woff2" fontWeight="500" />
<CustomFont fontFamily="Cannes Barlow" url={Barlow600} format="woff2" fontWeight="600" />
<CustomFont fontFamily="Cannes Barlow" url={Barlow700} format="woff2" fontWeight="700" />
<CustomFont fontFamily="Cannes Marker" url={Marker} format="woff2" fontWeight="400" />
<CustomFont fontFamily="Cannes Share Tech" url={ShareTech} format="woff2" fontWeight="400" />

{#snippet head()}<div class="holder"><Head /></div>{/snippet}
{#snippet desk()}
    <div class="holder beside">
        {#if session.layout.sideways}<Head />{/if}
        <Desk isSideFolded={isFolded} />
    </div>
{/snippet}

<div class="cn-table">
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
                    <Steps />
                </div>
                {#if !session.layout.compact}<BoxOffice />{/if}
                <DefaultTabs
                    bind:selectedTab={sideTab}
                    fontClass="text-[17px] font-bold leading-tight"
                    contentClass="p-0 mt-0 h-full overflow-auto rounded-none border-t-2 border-(--cn-tape) bg-transparent dark:bg-transparent"
                    activeTabClass="py-2 px-3 [&_svg]:hidden text-(--cn-ink) bg-(--cn-tape)"
                    inactiveTabClass="py-2 px-3 [&_svg]:hidden text-(--cn-light)"
                >
                    {#snippet playersPanel()}<PlayersPanel />{/snippet}
                    {#snippet history()}<History />{/snippet}
                    {#snippet chat()}
                        <GameChat
                            timeColor="text-(--cn-dim)"
                            messageTextColor="text-(--cn-light)"
                            composerTextColor="text-(--cn-light)"
                            messageHoverColor="hover:bg-(--cn-slate)"
                            bgColor="bg-transparent"
                            inputBgColor="bg-(--cn-slate)"
                            inputBorderColor="border-(--cn-hole)"
                            borderColor="border-0"
                        />
                    {/snippet}
                </DefaultTabs>
            </div>
        {/snippet}
        {#snippet gameContent()}
            <div
                class="game"
                class:compact={session.layout.compact}
                class:sideways={session.layout.sideways}
                bind:clientWidth={null, (width) => width && session.layout.measure(width)}
            >
                {#if !session.mapFills && !session.layout.sideways}{@render head()}{/if}
                <FilmEdge />
                <FilmEdge right />
                <MapStage {head} {desk} />
                {#if !session.mapFills}{@render desk()}{/if}
            </div>
        {/snippet}
    </DefaultTableLayout>
    <PlayerAid />
</div>

<style>
    .cn-table {
        --side-fold-tab-color: var(--cn-light);
        --side-fold-tab-bg: var(--cn-slate);
        --side-fold-tab-hover-bg: var(--cn-slate-low);
        --header-popover-border: 2px solid var(--cn-ink);
        --header-popover-radius: 5px;
        --header-popover-surface: var(--cn-paper);
        --header-popover-text: var(--cn-ink);
        --header-popover-dim: var(--cn-quiet);
        --header-popover-rule: var(--cn-paper-low);
        --header-popover-hover: var(--cn-paper-low);
        --header-popover-font: var(--cn-body);
        --header-popover-size: 16px;
        --header-popover-heading-font: var(--cn-body);
        --header-popover-heading-size: 18px;
        --header-popover-heading-weight: 700;
        --header-popover-button-padding: 6px 12px;
        --header-popover-button-border: 2px solid var(--cn-ink);
        --header-popover-button-radius: 5px;
        --header-popover-button-surface: var(--cn-paper);
        --header-popover-button-weight: 700;
        --header-popover-solid: var(--cn-gold);
        --header-popover-solid-text: var(--cn-ink);
        font-family: var(--cn-body);
        font-size: 16px;
        font-weight: 500;
        color: var(--cn-ink);
        background: var(--cn-film);
        touch-action: manipulation;
    }

    .game {
        display: grid;
        flex: 1;
        grid-template: auto minmax(34%, 1fr) minmax(0, auto) / 46px minmax(0, 1fr) 46px;
        grid-template-areas: 'head head head' 'left map right' 'left desk right';
        min-width: 0;
        min-height: 0;
        background: var(--cn-film);
    }

    .compact {
        grid-template-rows: auto minmax(calc(33.3% + 12px), 1fr) minmax(0, auto);
        grid-template-columns: 15px minmax(0, 1fr) 15px;
        grid-template-areas: 'head head head' 'left map right' 'desk desk desk';
    }

    .sideways {
        grid-template: minmax(0, 1fr) / 15px minmax(0, 1fr) 15px min(52%, 400px);
        grid-template-areas: 'left map right desk';
    }

    .game > .holder {
        grid-area: head;
    }

    .game > .beside {
        grid-area: desk;
    }

    .holder {
        container: table / inline-size;
        display: flex;
        flex-direction: column;
        width: 100%;
        min-width: 0;
        min-height: 0;
    }

    .side {
        display: flex;
        flex: 1;
        flex-direction: column;
        height: 100%;
        min-height: 0;
        border-right: 2px solid var(--cn-slate-low);
        color: var(--cn-light);
        background: var(--cn-film);
    }

    .steps {
        flex: none;
    }

    .cn-table :global(.table-scroller) {
        flex: 1;
        min-height: 0;
    }

    .cn-table :global(.table-scroller > div) {
        padding: 0;
    }

    .cn-table :global(:is(.game-column.game-column, .side-column.side-column)) {
        height: 100%;
    }

    .cn-table :global(.game-column.game-column) {
        margin: 0;
    }

    /* Under the head, where only the map's margin lies. */
    .cn-table :global(.side-fold-tab.side-fold-tab) {
        top: 128px;
        height: 40px;
        border: 2px solid var(--cn-hole);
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
</style>

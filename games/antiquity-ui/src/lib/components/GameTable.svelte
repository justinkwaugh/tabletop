<script lang="ts">
    import { untrack } from 'svelte'
    import {
        CustomFont,
        type DefaultTab,
        DefaultTableLayout,
        DefaultTabs,
        GameChat,
        type GameSession,
        HistoryControls
    } from '@tabletop/frontend-components'
    import { assert } from '@tabletop/common'
    import type { AntiquityProjectedState, HydratedAntiquityGameState } from '@tabletop/antiquity'
    import AlegreyaSans500 from '$lib/fonts/AlegreyaSans-500.woff2'
    import AlegreyaSans700 from '$lib/fonts/AlegreyaSans-700.woff2'
    import BodoniModa from '$lib/fonts/BodoniModa.woff2'
    import { GoodsFlights, setGoodsFlights } from '$lib/animators/goodsFlights.svelte.js'
    import { AntiquityGameSession } from '$lib/model/session.svelte.js'
    import { getGameSession, setGameSession } from '$lib/model/sessionContext.svelte.js'
    import ActionPanel from './ActionPanel.svelte'
    import CitiesView from './CitiesView.svelte'
    import GoodsInFlight from './GoodsInFlight.svelte'
    import History from './History.svelte'
    import MapStage from './MapStage.svelte'
    import PhoneAsk from './phone/PhoneAsk.svelte'
    import PhoneGoods from './phone/PhoneGoods.svelte'
    import ShelfView from './phone/ShelfView.svelte'
    import PlayerAid from './PlayerAid.svelte'
    import PlayersPanel from './PlayersPanel.svelte'
    import StockStrip from './StockStrip.svelte'
    import TurnBand from './TurnBand.svelte'

    let {
        gameSession
    }: { gameSession: GameSession<AntiquityProjectedState, HydratedAntiquityGameState> } = $props()
    setGameSession(
        untrack(() => {
            assert(
                gameSession instanceof AntiquityGameSession,
                'Antiquity needs its own game session'
            )
            return gameSession
        })
    )
    const session = getGameSession()
    const flights = new GoodsFlights(session)
    setGoodsFlights(flights)

    // As the container queries in the panels: below this the panel lies over the board.
    const NARROW = 780
    let sideTab: DefaultTab | undefined = $state()

    // On a phone the table is a row of columns, the game the last of them.
    let table: HTMLElement | undefined = $state()
    function showGame() {
        const columns = table?.querySelector('.table-scroller')
        columns?.scrollTo({ left: columns.scrollWidth, behavior: 'smooth' })
    }

    function onKey(event: KeyboardEvent) {
        const { target } = event
        if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return
        if (target instanceof HTMLElement && target.matches('input, textarea, [contenteditable]')) {
            return
        }
        if (event.key.toLowerCase() === 'r') session.city.turn()
    }
</script>

<svelte:window onkeydown={onKey} />

<CustomFont fontFamily="Antiquity Bodoni" url={BodoniModa} format="woff2" fontWeight="400 800" />
<CustomFont
    fontFamily="Antiquity Alegreya Sans"
    url={AlegreyaSans500}
    format="woff2"
    fontWeight="500"
/>
<CustomFont
    fontFamily="Antiquity Alegreya Sans"
    url={AlegreyaSans700}
    format="woff2"
    fontWeight="700"
/>

{#snippet historyControls()}
    <HistoryControls
        enabledColor="text-(--aq-on-table)"
        disabledColor="text-(--aq-on-table-off)"
        borderClass=""
    />
{/snippet}

<div class="aq-table" bind:this={table} {@attach flights.attach}>
    <DefaultTableLayout
        horizontalPadding={0}
        topPadding={0}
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
                fontClass="text-[16.5px] font-bold leading-tight"
                contentClass="p-0 mt-0 h-full overflow-auto bg-transparent dark:bg-transparent"
                activeTabClass="py-1 px-3 [&_svg]:hidden rounded-sm text-(--aq-ink) bg-(--aq-paper)"
                inactiveTabClass="py-1 px-3 [&_svg]:hidden rounded-sm text-(--aq-on-table) hover:bg-white/10"
            >
                {#snippet playersPanel()}
                    <PlayersPanel onvisit={showGame} />
                {/snippet}
                {#snippet history()}
                    <History />
                {/snippet}
                {#snippet chat()}
                    <GameChat
                        timeColor="text-(--aq-ink-quiet)"
                        messageTextColor="text-(--aq-ink)"
                        composerTextColor="text-(--aq-ink)"
                        messageHoverColor="hover:bg-(--aq-paper-hover)"
                        bgColor="bg-(--aq-paper)"
                        inputBgColor="bg-(--aq-paper-bright)"
                        inputBorderColor="border-(--aq-rule)"
                        borderColor="border border-(--aq-ink)"
                    />
                {/snippet}
            </DefaultTabs>
        {/snippet}
        {#snippet gameContent()}
            <div
                class="game"
                bind:clientWidth={null, (width) => (session.compact = (width ?? NARROW) < NARROW)}
            >
                {#if !(session.compact && session.mapFills)}<TurnBand />{/if}
                <div class="work">
                    {#if session.compact && !session.mapFills}<PhoneAsk />{/if}
                    <div class="place">
                        <div class="stage">
                            {#if session.shelf}<ShelfView
                                />{:else if session.place === 'cities'}<CitiesView
                                />{:else}<MapStage />{/if}
                        </div>
                        {#if !session.compact}<StockStrip />{/if}
                    </div>
                    {#if !session.compact}
                        <div class="panel"><ActionPanel /></div>
                    {:else if !session.mapFills}
                        <PhoneGoods />
                    {/if}
                </div>
            </div>
        {/snippet}
    </DefaultTableLayout>
    {#if !session.mapFills}<GoodsInFlight />{/if}
    <PlayerAid />
</div>

<style>
    .aq-table {
        font-family: var(--aq-body);
        font-size: 16px;
        font-weight: 500;
        font-variant-numeric: lining-nums;
        word-spacing: 0.06em;
        text-rendering: geometricPrecision;
        color: var(--aq-on-table);
        background: var(--aq-table);
        touch-action: manipulation;
    }

    .game {
        container: game / inline-size;
        display: flex;
        flex: 1;
        flex-direction: column;
        min-height: 0;
    }

    .work {
        display: flex;
        flex: 1;
        gap: 12px;
        min-height: 0;
        padding: 8px 10px 10px 12px;
    }

    .place {
        display: flex;
        flex: 1;
        flex-direction: column;
        gap: 8px;
        min-width: 0;
    }

    .stage {
        --zoom-controls-border: 1px solid #17120d;
        --zoom-controls-radius: 3px;
        --zoom-controls-background: var(--aq-paper);
        --zoom-controls-color: var(--aq-ink);
        --zoom-controls-off-color: var(--aq-ink-off);
        display: flex;
        flex: 1;
        flex-direction: column;
        min-height: 0;
    }

    .panel {
        flex: none;
        width: 374px;
        min-height: 0;
    }

    .aq-table :global(.side-column) {
        padding: 0 0 0 8px;
    }

    @container game (width < 1000px) {
        .panel {
            width: 340px;
        }
    }

    @container game (width < 780px) {
        .work {
            display: grid;
            grid-template: 'ask' auto 'place' minmax(0, 1fr) 'goods' auto / minmax(0, 1fr);
            gap: 0;
            padding: 0;
        }

        .place {
            grid-area: place;
            gap: 0;
            min-height: 0;
        }

        .stage {
            container: stage / size;
        }
    }

    /* A phone on its side has its goods and its panel beside the board. */
    @media (height < 480px) and (orientation: landscape) {
        @container game (width < 780px) {
            .work {
                grid-template: 'place goods' auto 'place ask' minmax(0, 1fr) / minmax(0, 1fr) 46%;
            }
        }

        /* Hardly any room beside the sidebar: the goods scroll, so the way on stays in sight. */
        @container game (width < 400px) {
            .work {
                grid-template-rows: minmax(0, auto) minmax(104px, 1fr);
            }
        }
    }

    /* A phone: the columns fill what the history controls above them leave, to every edge. */
    @media (width < 40rem) {
        .aq-table :global(.table-scroller) {
            flex: 1;
            min-height: 0;
        }

        .aq-table :global(.table-scroller > div) {
            padding: 0;
        }

        .aq-table :global(.game-column.game-column),
        .aq-table :global(.side-column.side-column) {
            height: 100%;
        }

        .aq-table :global(.side-column) {
            padding: 7px 6px 0;
        }
    }
</style>

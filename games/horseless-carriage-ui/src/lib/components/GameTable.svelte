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
    import type {
        HorselessProjectedState,
        HydratedHorselessGameState
    } from '@tabletop/horseless-carriage'
    import BarlowCondensed from '$lib/fonts/BarlowCondensed.woff2'
    import Bevan from '$lib/fonts/Bevan.woff2'
    import ExpectationsStage from '$lib/interludes/ExpectationsStage.svelte'
    import OfficesStage from '$lib/interludes/OfficesStage.svelte'
    import FactoryStage from '$lib/factory/FactoryStage.svelte'
    import FocusStage from '$lib/focus/FocusStage.svelte'
    import MarketStage from '$lib/market/MarketStage.svelte'
    import { HorselessGameSession } from '$lib/model/session.svelte.js'
    import { getGameSession, setGameSession } from '$lib/model/sessionContext.svelte.js'
    import MiniSigns from '$lib/players/MiniSigns.svelte'
    import PlayersPanel from '$lib/players/PlayersPanel.svelte'
    import RaceStage from '$lib/race/RaceStage.svelte'
    import ResearchStage from '$lib/research/ResearchStage.svelte'
    import ActionPanel from './ActionPanel.svelte'
    import History from './History.svelte'
    import PlaceKeys from './PlaceKeys.svelte'
    import PlayerAid from './PlayerAid.svelte'
    import Rail from './Rail.svelte'

    let {
        gameSession
    }: { gameSession: GameSession<HorselessProjectedState, HydratedHorselessGameState> } = $props()
    setGameSession(
        untrack(() => {
            assert(
                gameSession instanceof HorselessGameSession,
                'Horseless Carriage needs its own game session'
            )
            return gameSession
        })
    )
    const session = getGameSession()
    const { works, interludes } = session
    interludes.follow()

    // As the container queries of the table: below this the step has the shape for a phone.
    const NARROW = 780
    // A board passes under the keys to the places; anything else starts below them.
    const hasBoard = $derived(
        session.place === 'factory' || session.place === 'market' || session.place === 'research'
    )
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
        if (!session.keysReachFactory) return
        const isOnButton =
            target instanceof Element && target.closest('button, a, [role="button"]') !== null
        const key = event.key.toLowerCase()
        if (key === 'r') works.turn()
        else if (key === 'f') works.flip()
        else if (key === 'enter' && !isOnButton) works.accept()
        else if (key === 'delete' || key === 'backspace') works.remove()
    }
</script>

<svelte:window onkeydown={onKey} />

<CustomFont fontFamily="Horseless Bevan" url={Bevan} format="woff2" />
<CustomFont fontFamily="Horseless Barlow" url={BarlowCondensed} format="woff2" />

{#snippet historyControls(height?: string)}
    <HistoryControls
        {height}
        enabledColor="text-(--hc-on-belt)"
        disabledColor="text-(--hc-belt-line)"
        borderClass=""
    />
{/snippet}

<div
    class="hc-table"
    bind:this={table}
    style:--hc-room={session.room.wall}
    style:--hc-on={session.room.print}
    style:--hc-pick={session.room.pick}
>
    <DefaultTableLayout
        horizontalPadding={0}
        topPadding={0}
        sideWidth="342px"
        phoneColumns={{ sidePeekVw: 0, paged: true, sideWidth: '92vw' }}
    >
        {#snippet mobileControlsContent()}
            <div class="iron">{@render historyControls('h-[36px]')}</div>
        {/snippet}
        {#snippet sideContent()}
            <div class="controls">{@render historyControls()}</div>
            <DefaultTabs
                bind:selectedTab={sideTab}
                fontClass="text-[17px] leading-tight"
                contentClass="side-page p-0 mt-0 bg-transparent dark:bg-transparent"
                activeTabClass="side-tab side-tab-open [&_svg]:hidden"
                inactiveTabClass="side-tab [&_svg]:hidden"
            >
                {#snippet playersPanel()}
                    <PlayersPanel onvisit={showGame} />
                {/snippet}
                {#snippet history()}
                    <History />
                {/snippet}
                {#snippet chat()}
                    <div class="chat">
                        <GameChat
                            timeColor="text-(--hc-ink-quiet)"
                            messageTextColor="text-(--hc-ink)"
                            composerTextColor="text-(--hc-ink)"
                            messageHoverColor="hover:bg-(--hc-cream-low)"
                            bgColor="bg-(--hc-cream)"
                            inputBgColor="bg-white"
                            inputBorderColor="border-(--hc-rule)"
                            borderColor="border-3 border-(--hc-ink)"
                        />
                    </div>
                {/snippet}
            </DefaultTabs>
        {/snippet}
        {#snippet gameContent()}
            <div
                class="game"
                bind:clientWidth={null, (width) => (session.compact = (width ?? NARROW) < NARROW)}
            >
                <Rail />
                <div class="work">
                    {#if session.compact}
                        <div class="bar">
                            <MiniSigns />
                            {#if !interludes.current}<PlaceKeys />{/if}
                        </div>
                    {/if}
                    <ActionPanel />
                    <div class="stage" class:signed={session.keysHang && !hasBoard}>
                        {#if session.keysHang}<div class="signs"><PlaceKeys /></div>{/if}
                        {#if interludes.current?.kind === 'offices'}<OfficesStage
                                report={interludes.current.report}
                            />
                        {:else if interludes.current?.kind === 'expectations'}<ExpectationsStage
                                report={interludes.current.report}
                            />
                        {:else if interludes.current || session.place === 'race'}<RaceStage />
                        {:else if session.place === 'factory'}<FactoryStage />
                        {:else if session.place === 'research'}<ResearchStage />
                        {:else if session.place === 'focus'}<FocusStage />
                        {:else}<MarketStage />{/if}
                    </div>
                </div>
            </div>
        {/snippet}
    </DefaultTableLayout>
    <PlayerAid />
</div>

<style>
    .hc-table {
        --hc-dots: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='26' height='26'%3E%3Cg fill='%23141312' fill-opacity='.36'%3E%3Ccircle cx='6.5' cy='6.5' r='1.45'/%3E%3Ccircle cx='19.5' cy='19.5' r='1.45'/%3E%3C/g%3E%3C/svg%3E");
        --hc-rollers: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='34' height='14'%3E%3Ccircle cx='17' cy='9' r='8' fill='%232c2a28' stroke='%236b665c' stroke-width='2'/%3E%3Ccircle cx='17' cy='9' r='2' fill='%236b665c'/%3E%3C/svg%3E");
        font-family: var(--hc-body);
        font-size: 17px;
        font-variant-numeric: lining-nums;
        font-synthesis: none;
        color: var(--hc-on);
        background: var(--hc-room) var(--hc-dots);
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
        --poster: 350px;
        display: grid;
        flex: 1;
        grid-template:
            'poster stage' minmax(0, 1fr)
            'belt belt' auto / calc(var(--poster) + 34px) minmax(0, 1fr);
        min-height: 0;
    }

    .stage {
        position: relative;
        --zoom-controls-border: 2.5px solid var(--hc-ink);
        --zoom-controls-radius: 5px;
        --zoom-controls-background: var(--hc-cream);
        --zoom-controls-color: var(--hc-ink);
        --zoom-controls-off-color: var(--hc-ink-off);
        --full-screen-background: var(--hc-room);
        display: flex;
        grid-area: stage;
        flex-direction: column;
        min-width: 0;
        min-height: 0;
        padding: 14px 10px;
    }

    .signed {
        padding-top: 48px;
    }

    .signs {
        position: absolute;
        z-index: 2;
        top: 0;
        left: 10px;
    }

    /* Who is at the table, and what there is to look at. */
    .bar {
        display: flex;
        grid-area: bar;
        gap: 6px;
        padding: 6px 8px 5px;
    }

    .iron {
        background: var(--hc-ink);
    }

    .chat {
        height: 100%;
        padding: 12px;
    }

    /* The columns reach every edge. */
    .hc-table :global(.table-scroller) {
        flex: 1;
        min-height: 0;
    }

    .hc-table :global(.table-scroller > div) {
        padding: 0;
    }

    .hc-table :global(.game-column.game-column),
    .hc-table :global(.side-column.side-column) {
        height: 100%;
    }

    /* The side column is black iron, so that only the table has a company's color. */
    .hc-table :global(.side-column) {
        gap: 0;
        border-right: 3px solid var(--hc-ink);
        background: var(--hc-belt);
    }

    .hc-table :global(.game-column) {
        margin: 0;
    }

    .hc-table :global(.side-column > [role='tablist']) {
        flex: none;
        gap: 4px;
        align-items: center;
        height: 44px;
        margin: 0;
        padding: 0 10px 8px 6px;
        background: var(--hc-ink);
    }

    .hc-table :global(.side-tab) {
        min-height: 34px;
        padding: 3px 13px 5px;
        border-radius: 5px;
        color: var(--hc-on-belt);
    }

    .hc-table :global(.side-tab-open) {
        color: var(--hc-ink);
        background: var(--hc-on-belt);
    }

    .hc-table :global(.side-page) {
        container: side / size;
        flex: 1;
        min-height: 0;
        overflow: auto;
        scrollbar-width: none;
    }

    .controls {
        display: flex;
        flex: none;
        flex-direction: column;
        justify-content: center;
        height: 58px;
        padding: 0 8px;
        background: var(--hc-ink);
    }

    @container game (width < 1000px) {
        .work {
            --poster: 286px;
        }
    }

    @container game (width < 780px) {
        .work {
            grid-template:
                'bar' auto
                'poster' auto
                'stage' minmax(0, 1fr)
                'belt' auto / minmax(0, 1fr);
        }

        .stage {
            padding: 1px 6px 5px;
        }
    }

    /* A phone on its side has the step beside the board. */
    @media (height < 480px) and (orientation: landscape) {
        @container game (width < 780px) {
            .work {
                grid-template:
                    'stage bar' auto
                    'stage poster' minmax(0, 1fr)
                    'stage belt' auto / minmax(0, 1fr) 47%;
            }

            .stage {
                padding: 4px;
            }
        }
    }

    @media (height < 480px) {
        .controls {
            height: 44px;
        }
    }

    @media (width < 40rem) {
        .controls {
            display: none;
        }

        .hc-table :global(.side-column) {
            border-right: 0;
        }

        .hc-table :global(.side-column > [role='tablist']) {
            height: 48px;
        }
    }
</style>

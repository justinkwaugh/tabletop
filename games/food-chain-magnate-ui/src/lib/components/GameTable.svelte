<script lang="ts">
    import { untrack } from 'svelte'
    import { MediaQuery } from 'svelte/reactivity'
    import {
        CustomFont,
        DefaultTableLayout,
        DefaultTabs,
        GameChat,
        HistoryControls,
        ScalingWrapper,
        type GameSession
    } from '@tabletop/frontend-components'
    import { assert } from '@tabletop/common'
    import type {
        FoodChainProjectedState,
        HydratedFoodChainGameState
    } from '@tabletop/food-chain-magnate'
    import { FoodChainGameSession } from '$lib/model/session.svelte.js'
    import { setGameSession } from '$lib/model/sessionContext.svelte.js'
    import barlow from '$lib/fonts/Barlow-Regular-Latin.woff2'
    import barlowSemi from '$lib/fonts/Barlow-SemiBold-Latin.woff2'
    import condensedSemi from '$lib/fonts/BarlowCondensed-SemiBold-Latin.woff2'
    import condensedBold from '$lib/fonts/BarlowCondensed-Bold-Latin.woff2'
    import yellowtail from '$lib/fonts/Yellowtail-Regular-Latin.woff2'
    import ActionArea from './actions/ActionArea.svelte'
    import DinnerNote from './actions/DinnerNote.svelte'
    import PlayerAid from './aid/PlayerAid.svelte'
    import DinnerDialog from './aid/DinnerDialog.svelte'
    import Board from './board/Board.svelte'
    import Header from './Header.svelte'
    import History from './History.svelte'
    import MilestoneNote from './MilestoneNote.svelte'
    import Company from './players/Company.svelte'
    import PlayersPanel from './players/PlayersPanel.svelte'
    import TableStrip from './players/TableStrip.svelte'
    import CardDetail from './staff/CardDetail.svelte'
    import MilestoneDetail from './players/MilestoneDetail.svelte'
    import ReserveDetail from './players/ReserveDetail.svelte'

    let {
        gameSession
    }: { gameSession: GameSession<FoodChainProjectedState, HydratedFoodChainGameState> } = $props()
    const session = untrack(() => {
        assert(
            gameSession instanceof FoodChainGameSession,
            'Food Chain Magnate needs its own session'
        )
        return gameSession
    })
    setGameSession(session)

    const size = $derived({ width: session.tableBox.width, height: session.tableBox.height })
    const phone = new MediaQuery('(width < 40rem)')
    const still = new MediaQuery('(prefers-reduced-motion: reduce)')

    const shownInPlace = $derived(
        session.openCompany !== undefined &&
            session.gameState.players.some((player) => player.playerId === session.openCompany)
            ? session.openCompany
            : undefined
    )

    let frame: HTMLDivElement | undefined = $state()
    let wrapper: ScalingWrapper | undefined = $state()
    // The map is brought into view under the list, which stays where it is.
    function revealBoard() {
        frame?.scrollIntoView({ block: 'end', behavior: still.current ? 'auto' : 'smooth' })
    }
</script>

<CustomFont fontFamily="FCM Barlow" url={barlow} format="woff2" fontWeight="400" />
<CustomFont fontFamily="FCM Barlow" url={barlowSemi} format="woff2" fontWeight="600 700" />
<CustomFont fontFamily="FCM Barlow Condensed" url={condensedSemi} format="woff2" fontWeight="600" />
<CustomFont fontFamily="FCM Barlow Condensed" url={condensedBold} format="woff2" fontWeight="700" />
<CustomFont fontFamily="FCM Yellowtail" url={yellowtail} format="woff2" fontWeight="400" />

<div class="fcm-table" data-testid="fcm-table">
    <DefaultTableLayout
        sideWidth="clamp(320px, 25vw, 380px)"
        phoneColumns={{ sidePeekVw: 3, paged: true, sideWidth: '92dvw' }}
        topPadding={phone.current ? 0 : 8}
    >
        {#snippet mobileControlsContent()}
            <HistoryControls
                enabledColor="text-[var(--fc-paper)]"
                disabledColor="text-[var(--fc-paper)]/40"
                borderClass="border-b border-[var(--fc-counter-edge)]"
            />
        {/snippet}
        {#snippet sideContent()}
            <div class="max-sm:hidden">
                <HistoryControls
                    enabledColor="text-[var(--fc-paper)]"
                    disabledColor="text-[var(--fc-paper)]/40"
                    borderClass="rounded-[6px] border border-[var(--fc-counter-edge)]"
                />
            </div>
            <DefaultTabs
                playersTitle="Chains"
                activeTabClass="py-1 px-3 rounded-full bg-[var(--fc-paper)] text-[var(--fc-ink)] font-bold"
                inactiveTabClass="py-1 px-3 rounded-full text-[var(--fc-paper)] font-bold hover:bg-[var(--fc-counter-high)]"
            >
                {#snippet playersPanel()}
                    <PlayersPanel />
                {/snippet}
                {#snippet history()}
                    <History />
                {/snippet}
                {#snippet chat()}
                    <GameChat
                        timeColor="text-[var(--fc-mint)]"
                        messageTextColor="text-[var(--fc-paper)]"
                        composerTextColor="text-[var(--fc-paper)]"
                        messageHoverColor="hover:bg-[var(--fc-counter-high)]"
                        bgColor="bg-[var(--fc-counter)]"
                        inputBgColor="bg-[var(--fc-counter-high)]"
                        inputBorderColor="border-[var(--fc-counter-edge)]"
                        borderColor="border-[var(--fc-counter-edge)]"
                    />
                {/snippet}
            </DefaultTabs>
        {/snippet}
        {#snippet gameContent()}
            <div class="column" class:with-dinner={session.dinner !== undefined}>
                <div class="top">
                    <Header />
                    <div class="fc-checker"></div>
                    <div class="action-area fc-paper">
                        <ActionArea />
                    </div>
                    <TableStrip />
                    {#if shownInPlace}
                        <Company playerId={shownInPlace} brief />
                    {/if}
                    <MilestoneNote />
                </div>
                <DinnerNote onshow={revealBoard} />
                <div
                    class="board-frame"
                    bind:this={frame}
                    bind:clientWidth={session.boardRoomWidth}
                    bind:clientHeight={session.boardRoomHeight}
                >
                    <ScalingWrapper
                        bind:this={wrapper}
                        justify="center"
                        controls="bottom-left"
                        controlsYieldToTouch
                        maxScale={2.5}
                        renderAtViewScale
                        expandable
                    >
                        <div style:width="{size.width}px" style:height="{size.height}px">
                            <Board viewScale={wrapper?.viewScale() ?? 1} />
                        </div>
                    </ScalingWrapper>
                </div>
            </div>
        {/snippet}
    </DefaultTableLayout>
    <PlayerAid />
    <DinnerDialog />
    <CardDetail />
    <ReserveDetail />
    <MilestoneDetail />
</div>

<style>
    .column {
        display: flex;
        flex-direction: column;
        height: 100%;
        min-height: 0;
    }
    .top {
        flex-shrink: 0;
    }
    /* The iPhone Home Screen app misdraws the column, and taps miss what it shows, after the
       column stops being scrollable. Opening and closing a chain's panel flips it whenever the
       table fits the screen exactly, so the column keeps one point to scroll. */
    @media (pointer: coarse) {
        .column {
            flex-shrink: 0;
            height: auto;
            min-height: calc(100% + 1px);
        }
    }
    .action-area {
        border-bottom: 2px solid var(--fc-ink);
    }
    @media (max-width: 639px) {
        .fcm-table :global(.side-column) {
            padding-top: 8px;
        }
    }
    .board-frame {
        position: relative;
        flex: 1 1 auto;
        min-height: 50dvh;
        overflow: hidden;
    }
    @media (min-width: 1100px) {
        .column.with-dinner {
            display: grid;
            grid-template:
                'top top' auto
                'board note' minmax(50dvh, 1fr) / minmax(0, 1fr) 290px;
        }
        .with-dinner .top {
            grid-area: top;
        }
        .with-dinner .board-frame {
            grid-area: board;
            min-height: 0;
        }
    }
</style>

<script lang="ts">
    import { onDestroy, untrack } from 'svelte'
    import { prefersReducedMotion } from 'svelte/motion'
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
    import type { HydratedZimbabweGameState, ZimbabweGameState } from '@tabletop/great-zimbabwe'
    import { ZimbabweGameSession } from '$lib/model/session.svelte.js'
    import { setGameSession } from '$lib/model/sessionContext.svelte.js'
    import skranji from '$lib/fonts/Skranji-Regular-Latin.woff2'
    import skranjiBold from '$lib/fonts/Skranji-Bold-Latin.woff2'
    import inter from '$lib/fonts/Inter-Variable-Latin.woff2'
    import ActionArea from './actions/ActionArea.svelte'
    import PlayerAid from './aid/PlayerAid.svelte'
    import HistoryMapDialog from './HistoryMapDialog.svelte'
    import Board, { boardSize } from './board/Board.svelte'
    import CardDetail from './cards/CardDetail.svelte'
    import CardsDialog from './cards/CardsDialog.svelte'
    import CardsPane from './cards/CardsPane.svelte'
    import Header from './Header.svelte'
    import History from './History.svelte'
    import PlayersPanel from './players/PlayersPanel.svelte'
    import Standings from './players/Standings.svelte'

    let {
        gameSession
    }: { gameSession: GameSession<ZimbabweGameState, HydratedZimbabweGameState> } = $props()
    const session = untrack(() => {
        assert(
            gameSession instanceof ZimbabweGameSession,
            'The Great Zimbabwe needs its own session'
        )
        return gameSession
    })
    setGameSession(session)

    const size = $derived(boardSize(session.gameState.players.length))
    const phone = new MediaQuery('(width < 40rem)')

    // Between a phone and a wide screen there is no room for the cards' column: they open as a
    // dialog.
    const cardsBeside = new MediaQuery('(width < 40rem), (min-width: 1280px)')
    let cardsPane: HTMLElement | undefined = $state()
    let gameColumn: HTMLElement | undefined = $state()

    // The session asks for the cards; where they stand beside the map this brings them into
    // view, and where they do not it answers no and the session opens the dialog.
    function scrolling(): ScrollBehavior {
        return prefersReducedMotion.current ? 'instant' : 'smooth'
    }
    session.cardsColumn = {
        show() {
            if (!cardsBeside.current || !cardsPane) return false
            cardsPane.scrollIntoView({ behavior: scrolling(), inline: 'end', block: 'nearest' })
            cardsPane.focus({ preventScroll: true })
            return true
        },
        leave() {
            if (!cardsBeside.current) return
            gameColumn?.scrollIntoView({
                behavior: scrolling(),
                inline: 'center',
                block: 'nearest'
            })
        }
    }
    onDestroy(() => {
        session.cardsColumn = undefined
    })
</script>

<CustomFont fontFamily="GZ Skranji" url={skranji} format="woff2" fontWeight="400" />
<CustomFont fontFamily="GZ Skranji" url={skranjiBold} format="woff2" fontWeight="700" />
<CustomFont fontFamily="GZ Inter" url={inter} format="woff2" fontWeight="100 900" />

<div class="gz-table" data-testid="gz-table">
    <DefaultTableLayout
        showEndSidebar={cardsBeside.current}
        sideWidth="clamp(320px, 24vw, 370px)"
        phoneColumns={{ sidePeekVw: 3, paged: true, sideWidth: '90dvw' }}
        topPadding={phone.current ? 0 : 8}
    >
        {#snippet mobileControlsContent()}
            <HistoryControls
                enabledColor="text-[var(--gz-bone)]"
                disabledColor="text-[var(--gz-bone)]/40"
                borderClass="border-b border-[var(--gz-edge)]"
            />
        {/snippet}
        {#snippet sideContent()}
            <div class="max-sm:hidden">
                <HistoryControls
                    enabledColor="text-[var(--gz-bone)]"
                    disabledColor="text-[var(--gz-bone)]/40"
                    borderClass="rounded-[6px] border border-[var(--gz-edge)]"
                />
            </div>
            <DefaultTabs
                playersTitle="Empires"
                activeTabClass="py-1 px-3 rounded-[6px] bg-[var(--gz-ochre)] text-[var(--gz-ochre-ink)] font-bold"
                inactiveTabClass="py-1 px-3 rounded-[6px] text-[var(--gz-bone)] font-bold hover:bg-[var(--gz-earth-high)]"
            >
                {#snippet playersPanel()}
                    <PlayersPanel />
                {/snippet}
                {#snippet history()}
                    <History />
                {/snippet}
                {#snippet chat()}
                    <GameChat
                        timeColor="text-[var(--gz-bone-dim)]"
                        messageTextColor="text-[var(--gz-bone)]"
                        composerTextColor="text-[var(--gz-bone)]"
                        messageHoverColor="hover:bg-[var(--gz-earth-high)]"
                        bgColor="bg-[var(--gz-earth)]"
                        inputBgColor="bg-[var(--gz-char)]"
                        inputBorderColor="border-[var(--gz-edge)]"
                        borderColor="border-[var(--gz-edge)]"
                    />
                {/snippet}
            </DefaultTabs>
        {/snippet}
        {#snippet endContent()}
            <CardsPane bind:pane={cardsPane} />
        {/snippet}
        {#snippet gameContent()}
            <div class="column" bind:this={gameColumn}>
                <div class="top">
                    <Header />
                    <div class="gz-frieze"></div>
                    <div class="action-area">
                        <ActionArea />
                    </div>
                    <Standings />
                </div>
                <div class="board-frame">
                    <!-- A phone cannot show the whole map with squares large enough to press: it
                         rests filling the frame instead, and pans to the rest. -->
                    <ScalingWrapper
                        justify="center"
                        controls="bottom-left"
                        controlsYieldToTouch
                        maxScale={2}
                        coverBelowScale={0.3}
                        renderAtViewScale
                        expandable
                    >
                        <div style:width="{size.width}px" style:height="{size.height}px">
                            <Board />
                        </div>
                    </ScalingWrapper>
                </div>
            </div>
        {/snippet}
    </DefaultTableLayout>
    <CardsDialog />
    <PlayerAid />
    <HistoryMapDialog />
    <CardDetail />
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
    .action-area {
        background: var(--gz-earth);
        border-bottom: 1px solid var(--gz-edge);
    }
    /* On a phone the game column starts right under the history controls; the side column keeps
       its room above the tabs, where the unread mark of Chat sits. */
    @media (max-width: 639px) {
        .gz-table :global(.side-column) {
            padding-top: 8px;
        }
    }
    /* The map keeps half the screen; a taller action panel makes the column scroll instead. */
    .board-frame {
        position: relative;
        flex: 1 1 auto;
        min-height: 50dvh;
        overflow: hidden;
    }
</style>

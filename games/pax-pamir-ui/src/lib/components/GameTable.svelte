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
        type GameSession
    } from '@tabletop/frontend-components'
    import { assert } from '@tabletop/common'
    import type { HydratedPaxGameState, PaxGameState } from '@tabletop/pax-pamir'
    import { CardAnimator, setCardAnimator } from '$lib/animators/cardAnimator.svelte.js'
    import { PaxGameSession } from '$lib/model/session.svelte.js'
    import { setGameSession } from '$lib/model/sessionContext.svelte.js'
    import { PAPER_ART } from '$lib/utils/art.js'
    import slab from '$lib/fonts/AlfaSlabOne-Latin.woff2'
    import caladea from '$lib/fonts/Caladea-Regular-Latin.woff2'
    import caladeaBold from '$lib/fonts/Caladea-Bold-Latin.woff2'
    import caladeaItalic from '$lib/fonts/Caladea-Italic-Latin.woff2'
    import ActionArea from './actions/ActionArea.svelte'
    import PlayerAid from './aid/PlayerAid.svelte'
    import StrengthDialog from './aid/StrengthDialog.svelte'
    import CardSheet from './cards/CardSheet.svelte'
    import WazirSheet from './cards/WazirSheet.svelte'
    import Header from './Header.svelte'
    import HeadlineBand from './HeadlineBand.svelte'
    import History from './History.svelte'
    import MapPane from './map/MapPane.svelte'
    import MarketDialog from './market/MarketDialog.svelte'
    import MarketPane from './market/MarketPane.svelte'
    import MyHand from './players/MyHand.svelte'
    import PlayersPanel from './players/PlayersPanel.svelte'
    import ReadyPowers from './players/ReadyPowers.svelte'
    import TableauRing from './players/TableauRing.svelte'
    import SupremacyStrip from './SupremacyStrip.svelte'

    let { gameSession }: { gameSession: GameSession<PaxGameState, HydratedPaxGameState> } = $props()
    const session = untrack(() => {
        assert(gameSession instanceof PaxGameSession, 'Pax Pamir needs its own session')
        return gameSession
    })
    setGameSession(session)
    const cards = setCardAnimator(new CardAnimator(session))

    const phone = new MediaQuery('(width < 40rem)')

    // Between a phone and a wide screen there is no room for the market's column: it opens as a
    // dialog.
    const marketBeside = new MediaQuery('(width < 40rem), (min-width: 1280px)')
    let marketPane: HTMLElement | undefined = $state()
    let gameColumn: HTMLElement | undefined = $state()

    function scrolling(): ScrollBehavior {
        return prefersReducedMotion.current ? 'instant' : 'smooth'
    }
    session.marketColumn = {
        show() {
            if (!marketBeside.current || !marketPane) return false
            marketPane.scrollIntoView({ behavior: scrolling(), inline: 'end', block: 'nearest' })
            marketPane.focus({ preventScroll: true })
            return true
        },
        leave() {
            if (!phone.current) return
            gameColumn?.scrollIntoView({
                behavior: scrolling(),
                inline: 'center',
                block: 'nearest'
            })
        }
    }
    onDestroy(() => {
        session.marketColumn = undefined
    })
</script>

<CustomFont fontFamily="PP Slab" url={slab} format="woff2" fontWeight="400" />
<CustomFont fontFamily="PP Caladea" url={caladea} format="woff2" fontWeight="400" />
<CustomFont fontFamily="PP Caladea" url={caladeaBold} format="woff2" fontWeight="700" />
<CustomFont
    fontFamily="PP Caladea"
    url={caladeaItalic}
    format="woff2"
    fontWeight="400"
    fontStyle="italic"
/>

<div
    class="pp-table"
    data-testid="pp-table"
    style:--pp-paper-art="url({PAPER_ART})"
    {@attach cards.attach}
>
    <DefaultTableLayout
        showEndSidebar={marketBeside.current}
        sideWidth="clamp(320px, 24vw, 370px)"
        phoneColumns={{ sidePeekVw: 3, paged: true, sideWidth: '90dvw' }}
        topPadding={0}
    >
        {#snippet mobileControlsContent()}
            <HistoryControls
                enabledColor="text-[var(--pp-ivory)]"
                disabledColor="text-[var(--pp-ivory)]/40"
                borderClass="border-b border-[var(--pp-edge)]"
            />
        {/snippet}
        {#snippet sideContent()}
            <div class="max-sm:hidden">
                <HistoryControls
                    enabledColor="text-[var(--pp-ivory)]"
                    disabledColor="text-[var(--pp-ivory)]/40"
                    borderClass="rounded-[4px] border border-[var(--pp-edge)]"
                />
            </div>
            <DefaultTabs
                playersTitle="Factions"
                activeTabClass="py-1 px-3 rounded-[4px] bg-[var(--pp-ivory)] text-[var(--pp-ink)] font-bold"
                inactiveTabClass="py-1 px-3 rounded-[4px] text-[var(--pp-ivory)] font-bold hover:bg-[var(--pp-wool-high)]"
            >
                {#snippet playersPanel()}
                    <PlayersPanel />
                {/snippet}
                {#snippet history()}
                    <History />
                {/snippet}
                {#snippet chat()}
                    <GameChat
                        timeColor="text-[var(--pp-dim)]"
                        messageTextColor="text-[var(--pp-ivory)]"
                        composerTextColor="text-[var(--pp-ivory)]"
                        messageHoverColor="hover:bg-[var(--pp-wool-high)]"
                        bgColor="bg-[var(--pp-wool)]"
                        inputBgColor="bg-[var(--pp-night)]"
                        inputBorderColor="border-[var(--pp-edge)]"
                        borderColor="border-[var(--pp-edge)]"
                    />
                {/snippet}
            </DefaultTabs>
        {/snippet}
        {#snippet endContent()}
            <MarketPane bind:pane={marketPane} />
        {/snippet}
        {#snippet gameContent()}
            <div class="column" bind:this={gameColumn}>
                <Header />
                <div class="scroller" data-testid="pp-column">
                    <div class="scrolled">
                        <div class="action-area"><ActionArea /></div>
                        <ReadyPowers />
                        <TableauRing />
                        <SupremacyStrip />
                        <HeadlineBand />
                        <MapPane />
                        <!-- Beside the map the Factions column shows the hand; a phone turns to it. -->
                        {#if phone.current}<MyHand />{/if}
                    </div>
                </div>
            </div>
        {/snippet}
    </DefaultTableLayout>
    <MarketDialog />
    <PlayerAid />
    <StrengthDialog />
    <CardSheet />
    <WazirSheet />
</div>

<style>
    .column {
        display: flex;
        flex-direction: column;
        height: 100%;
    }
    /* Only this scrolls, so that the header stays put even where scrolling springs back. */
    .scroller {
        flex: 1 1 auto;
        min-height: 0;
        overflow-y: auto;
        overscroll-behavior-y: contain;
        scrollbar-width: thin;
        scrollbar-color: var(--pp-edge) transparent;
    }
    .scrolled {
        display: flex;
        flex-direction: column;
        /* A point over, so that iOS keeps the column scrolling whatever it holds. */
        min-height: calc(100% + 1px);
    }
    .action-area {
        flex-shrink: 0;
        background: var(--pp-wool);
    }
    /* The headers of the table and the market start at the very top. The side column keeps its room
       there: on a phone the unread mark of Chat sits in it. */
    .pp-table :global(.side-column) {
        padding-top: 8px;
    }
</style>

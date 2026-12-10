<script lang="ts">
    import type { MoneyFormat } from '../presentation/money.js'
    import './historyCard.css'
    import './playerTint.css'
    import type { AuctionLot } from '@tabletop/18xx'
    import type { GameAction } from '@tabletop/common'
    import type { AuctionHistoryCard } from './auctionHistory.js'
    import type { HistoryDescription } from './historyDescription.js'
    import PrivateSwatchText from '../privates/PrivateSwatchText.svelte'
    import type { PrivateSwatchParts } from '../privates/privateSwatchText.js'
    let {
        money,
        card,
        lot,
        lotName,
        privateParts,
        playerName,
        playerColor,
        describe
    }: {
        money: MoneyFormat
        card: AuctionHistoryCard
        lot: AuctionLot
        lotName: string
        privateParts: PrivateSwatchParts
        playerName: (id: string) => string
        playerColor: (id: string) => string
        describe: (action: GameAction) => HistoryDescription
    } = $props()
</script>

<article class="history-card" aria-label={`${lotName} auction history`}>
    <header
        class="history-card-header player-tinted-header"
        style:--player-color={playerColor(card.offer.playerId)}
    >
        <div class="history-entry">
            <strong>{playerName(card.offer.playerId)}</strong> offered
            <strong><PrivateSwatchText text={lotName} parts={privateParts} /></strong> for auction
        </div>
    </header>
    <div class="events">
        {#each card.events as event (event.id)}
            <div class="history-entry">
                <span>{playerName(event.playerId)}</span>
                {#if event.type === 'BidOnAuctionLot'}<span
                        >bid <strong>{money(event.amount)}</strong></span
                    >{:else}<span class="passed">passed</span>{/if}
            </div>
        {/each}
        {#each card.income as action (action.id)}
            {@const { text, detail, routine } = describe(action)}
            {#if !routine}
                <div class="history-entry income">
                    <strong><PrivateSwatchText {text} parts={privateParts} /></strong>
                    <span
                        >{#if detail}<PrivateSwatchText
                                text={detail}
                                parts={privateParts}
                            />{/if}</span
                    >
                </div>
            {/if}
        {/each}
        {#if card.award && card.resolution}
            <div class="history-entry winner">
                <strong>{playerName(card.award.playerId)} won</strong><strong
                    >{money(card.award.price)}</strong
                >
            </div>
        {:else if !card.events.length}<div class="initial">
                Starting value <strong>{money(lot.price)}</strong>
            </div>{/if}
    </div>
</article>

<style>
    article {
        border: 0;
        border-radius: 0;
        margin: var(--history-item-gap, 0.417em) 0;
        background: transparent;
        color: var(--rail-text, #514538);
        font-size: 1em;
        line-height: 1.4;
    }
    .history-card-header {
        border-radius: 0;
    }
    header .history-entry {
        padding: 0;
    }
    .history-entry {
        width: 100%;
        box-sizing: border-box;
        border: 0;
        background: none;
        color: inherit;
        font: inherit;
        text-align: left;
        padding: 0.25em 0.5em;
    }
    strong {
        font-weight: 600;
    }
    .events {
        padding: 0.25em 0;
    }
    .events .history-entry,
    .initial {
        display: flex;
        justify-content: space-between;
        gap: 0.667em;
        padding: 0.167em 0.5em;
    }
    .passed,
    .initial {
        color: var(--rail-muted, #887664);
    }
    .events .history-entry.income {
        display: block;
    }
    .income span {
        display: block;
        color: var(--rail-muted, #887664);
    }
    .events .history-entry.winner {
        border-top: 1px solid var(--rail-border, #e3d9cd);
        margin-top: 0.25em;
        padding-top: 0.25em;
    }
</style>

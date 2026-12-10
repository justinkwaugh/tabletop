<script lang="ts">
    import type { EighteenXXSessionView } from '../session/eighteenXXSession.svelte.js'
    import AuctionPlayers from './AuctionPlayers.svelte'
    import { auctionSummaryPlayers } from './auctionSummary.js'
    import AuctionBidControl from './AuctionBidControl.svelte'
    import { cardBid, cardButtons, cardLeader } from './privateCardAuction.js'
    let { session, lotId }: { session: EighteenXXSessionView; lotId: string } = $props()
    const money = $derived(session.presentation.money)
    const bid = $derived(cardBid(session, lotId))
    const leader = $derived(cardLeader(session, lotId))
    const buttons = $derived(cardButtons(session, lotId))
    const lowered = $derived(
        session.descendingSale.lots.find((lot) => lot.id === lotId && lot.timesLowered)
    )
</script>

{#if bid || leader}
    <div class="frame" data-card-controls>
        <div class="auction" role="group" aria-label={`Auction of ${session.companyName(lotId)}`}>
            {#if leader}<div class="figure">
                    <span
                        >{leader.label}
                        <AuctionPlayers
                            players={auctionSummaryPlayers(session, [leader.playerId])}
                        /></span
                    >{#if leader.bid !== undefined}<strong>{money(leader.bid)}</strong>{/if}
                </div>{/if}
            {#if bid?.cash !== undefined}<div class="figure">
                    <span>Available</span><strong>{money(bid.cash)}</strong>
                </div>{/if}
            {#if bid}<AuctionBidControl
                    {money}
                    inline
                    amount={bid.amount}
                    increment={bid.increment}
                    canBid={bid.canBid(bid.amount)}
                    canDecrease={bid.canBid(bid.amount - bid.increment)}
                    canIncrease={bid.canBid(bid.amount + bid.increment)}
                    canPass={bid.canPass}
                    onChange={bid.onChange}
                    onBid={() => void bid.onBid()}
                    onPass={bid.onPass && (() => void bid.onPass?.())}
                />{/if}
        </div>
    </div>
{:else if buttons.length || lowered}
    <div class="auction">
        {#if lowered}<div class="figure">
                <span>Lowered {lowered.timesLowered}×</span><strong>{money(lowered.price)}</strong>
            </div>{/if}
        {#if buttons.length}<div class="buttons">
                {#each buttons as { label, name, disabled, click } (name)}
                    <button aria-label={name} {disabled} onclick={() => void click()}
                        >{label}</button
                    >
                {/each}
            </div>{/if}
    </div>
{/if}

<style>
    .frame {
        container: private-auction / inline-size;
    }
    .auction {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 8px;
        border-top: 1px solid var(--rail-border, #c9baa5);
        color: var(--rail-text, #514538);
        font-size: 12px;
    }
    .figure {
        display: flex;
        justify-content: space-between;
        gap: 8px;
        padding: 0 4px;
    }
    .figure + .figure {
        margin-top: -4px;
    }
    /* The line fits the narrow card. */
    .auction :global(.controls.inline) {
        flex-wrap: wrap;
        gap: 4px;
    }
    .auction :global(.controls.inline button) {
        padding: 0 8px;
    }
    .auction :global(.controls.inline > button) {
        flex: 1;
    }
    .auction :global(.controls.inline .amount-control) {
        flex: none;
    }
    .auction :global(.controls.inline .amount) {
        padding: 0 4px;
    }
    .auction :global(.controls.inline .amount-control button) {
        width: 26px;
        padding: 0;
    }
    @container private-auction (min-width: 260px) {
        .auction :global(.controls.inline .amount-control) {
            flex: 0 0 148px;
        }
        .auction :global(.controls.inline .amount-control button) {
            width: 32px;
        }
        .auction :global(.controls.inline) {
            gap: 6px;
        }
    }
    .buttons {
        display: flex;
        gap: 8px;
    }
    .buttons button {
        flex: 1;
        height: 32px;
        padding: 0 10px;
        border: 1px solid var(--rail-border, #c7b8a6);
        border-radius: 6px;
        background: transparent;
        color: var(--rail-text, #514536);
        font: inherit;
        font-size: 13px;
        font-weight: 600;
        cursor: pointer;
    }
    .buttons button:first-child {
        flex: 2;
        border-color: var(--rail-focus, #695540);
        background: var(--rail-solid, #695540);
        color: var(--rail-solid-text, #fffaf4);
    }
    .buttons button:disabled {
        opacity: 0.35;
        cursor: default;
    }
    .buttons button:focus-visible {
        outline: 2px solid var(--rail-focus, #a87948);
        outline-offset: 2px;
    }
</style>

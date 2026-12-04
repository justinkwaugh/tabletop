<script lang="ts">
    import {
        purchaseForfeited,
        sameOwner,
        type Owner,
        type SharePurchaseDetails
    } from '@tabletop/18xx'
    import OwnerChoice from './OwnerChoice.svelte'
    import { ownerShortLabel } from './ownerLabels.js'
    import { playerPurchaseContribution } from './purchaseContribution.js'
    import { marketSourcesFirst, shareSourceName } from './purchaseSources.js'
    import type { CompanyShareOffer, CompanyTrades } from '../session/stockModule.svelte.js'
    import './tradePopover.css'
    import type { EighteenXXSessionView } from '../session/eighteenXXSession.svelte.js'

    let {
        session,
        trades,
        onTrade
    }: {
        session: EighteenXXSessionView
        trades: CompanyTrades
        /** A trade was pressed, before it is sent. */
        onTrade: () => void
    } = $props()

    const money = $derived(session.presentation.money)
    /** A two-player purchase that first takes a pool share out of the game (18Chesapeake §14.3). */
    function removalNote(details: SharePurchaseDetails): string | undefined {
        if (!details.removedCertificateIds?.length) return undefined
        return purchaseForfeited(details) ? 'removed, nothing bought' : 'another removed'
    }
    let chosenBuyer = $state<Owner>()
    const buyer = $derived(
        trades.buyers.find((candidate) => chosenBuyer && sameOwner(candidate, chosenBuyer)) ??
            trades.buyers[0]
    )
    const offers = $derived(marketSourcesFirst(trades.offers, session.presentation.marketPoolId))

    function purchaseFor(offer: CompanyShareOffer) {
        return offer.purchases.find((purchase) => buyer && sameOwner(purchase.request.buyer, buyer))
    }
    function sourceName(offer: CompanyShareOffer) {
        return shareSourceName(offer.certificate, session)
    }
    function certificateNote({ certificate }: CompanyShareOffer) {
        return [
            certificate.number === undefined ? '' : `#${certificate.number}`,
            certificate.president || certificate.shares !== 1 ? `${certificate.shares} shares` : '',
            certificate.president ? session.terms.president : ''
        ]
            .filter(Boolean)
            .join(' · ')
    }
    function trade(press: () => Promise<void>) {
        onTrade()
        void press()
    }
</script>

<div class="trade-content">
    {#if offers.length}
        <div class="trade-line">
            <span class="line-label">Buy</span>
            <div class="line-body">
                {#if trades.buyers.length > 1}<OwnerChoice
                        {session}
                        owners={trades.buyers}
                        selected={buyer}
                        label="Buy as"
                        onChoose={(candidate) => (chosenBuyer = candidate)}
                    />{/if}
                <div class="chips">
                    {#each offers as offer (offer.certificate.id)}
                        {@const purchase = purchaseFor(offer)}
                        {@const note = certificateNote(offer)}
                        {@const removal = purchase && removalNote(purchase.details)}
                        {@const contribution =
                            purchase && purchase.request.buyer.kind === 'company'
                                ? playerPurchaseContribution(purchase.details, session.myPlayer?.id)
                                : 0}
                        <button
                            class="chip buy"
                            disabled={!purchase}
                            aria-label={purchase
                                ? `Buy from ${sourceName(offer)} for ${money(purchase.details.price)}`
                                : `Buy from ${sourceName(offer)}`}
                            onclick={() =>
                                purchase && trade(() => session.stock.buy(purchase.request))}
                        >
                            <span>{sourceName(offer)}</span>
                            {#if note}<small>{note}</small>{/if}
                            {#if removal}<small>{removal}</small>{/if}
                            {#if purchase}<strong>{money(purchase.details.price)}</strong>{/if}
                            {#if contribution > 0}<small>you + {money(contribution)}</small>{/if}
                        </button>
                    {/each}
                </div>
            </div>
        </div>
    {/if}
    {#each trades.sales as group (ownerShortLabel(session, group.seller))}
        <div class="trade-line">
            <span class="line-label"
                >Sell{#if group.seller.kind === 'company'}{' '}{ownerShortLabel(
                        session,
                        group.seller
                    )}{/if}</span
            >
            <div class="chips">
                {#each group.sales as sale (sale.shares)}
                    <button
                        class="chip sell"
                        aria-label={`Sell ${sale.shares} ${sale.shares === 1 ? 'share' : 'shares'} for ${money(sale.proceeds)}`}
                        onclick={() => trade(() => session.stock.sell(sale.request))}
                    >
                        <span>{sale.shares}</span>
                        <strong>{money(sale.proceeds)}</strong>
                    </button>
                {/each}
            </div>
        </div>
    {/each}
</div>

<style>
    .trade-line {
        display: grid;
        grid-template-columns: minmax(34px, max-content) 1fr;
        align-items: start;
        gap: 8px;
        margin-top: 10px;
    }
    .line-label {
        padding-top: 7px;
        color: var(--rail-muted, #95816a);
        font-size: 12px;
        white-space: nowrap;
    }
    .line-body {
        display: grid;
        gap: 6px;
    }
    .chips {
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
        max-width: 280px;
    }
    .chip {
        display: grid;
        justify-items: center;
        min-width: 52px;
        border: 1px solid transparent;
        border-radius: 4px;
        padding: 2px 8px;
        color: #fff;
        font: inherit;
        line-height: 1.25;
        cursor: pointer;
    }
    .chip span {
        font-size: 12px;
    }
    .chip small {
        font-size: 10px;
        opacity: 0.85;
    }
    .chip.buy {
        border-color: var(--trade-buy-border);
        background: var(--trade-buy);
    }
    .chip.sell {
        border-color: var(--trade-sell-border);
        background: var(--trade-sell);
    }
    .chip:disabled {
        opacity: 0.4;
        cursor: default;
    }
    .chip:hover:not(:disabled) {
        filter: brightness(1.12);
    }
    .chip:focus-visible {
        outline: 2px solid var(--rail-focus, #a87948);
        outline-offset: 1px;
    }
    .trade-content > .trade-line:first-child {
        margin-top: 0;
    }
</style>

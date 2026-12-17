<script lang="ts">
    import ModalPanel from '../presentation/ModalPanel.svelte'
    import CompanyToken from '../tokens/CompanyToken.svelte'
    import type { SizedCompanySessionView } from '../session/sizedCompanySession.svelte.js'
    import type { BidderPower, BuyerPower, BuyingPower } from './buyingPower.js'
    let { session, power }: { session: SizedCompanySessionView; power: BuyingPower } = $props()
    const money = $derived(session.presentation.money)
    const name = (id: string) => session.companyName(id)
    const statuses: Record<BidderPower['status'], string> = {
        'high-bid': 'high bid',
        passed: 'passed',
        'to-bid': 'to bid',
        in: ''
    }
    const zones = { acquisition: 'Acquisition zone', liquidation: 'Liquidation zone' }
    let showingCompanies = $state(false)
    /** The president of the company for sale bids only the minimum. */
    const ownerRule = $derived(
        power.ownerRaise === undefined
            ? 'the minimum bid each time'
            : `${money(power.ownerRaise)} over the high bid each time`
    )

    /** Why a bidder none of whose companies can pay the minimum is out of the running. */
    const shortfall = (bidder: BidderPower) =>
        power.buyers.some((buyer) => buyer.playerId === bidder.playerId && !buyer.zone)
            ? `can’t reach ${money(power.minimum)}`
            : 'no company can buy'
    const limitOf = (companyId: string) =>
        power.buyers.find((buyer) => buyer.companyId === companyId)?.limit ?? 0
    const limitText = (buyer: BuyerPower) =>
        buyer.zone
            ? zones[buyer.zone]
            : buyer.limit > 0
              ? `up to ${money(buyer.limit)}`
              : 'can’t pay'
</script>

{#snippet dot(playerId: string)}
    <span class="dot" style:background={session.playerColorValue(playerId)} aria-hidden="true"
    ></span>
{/snippet}

{#snippet token(companyId: string)}
    <span class="token"
        ><CompanyToken appearance={session.mapView.stations[companyId]} size={18} /></span
    >
{/snippet}

<h3>Who can buy</h3>
<ul class="power" aria-label="Who can buy">
    {#each power.bidders as bidder (bidder.playerId)}
        <li class:out={bidder.status === 'passed'} class:current={bidder.status === 'to-bid'}>
            <span class="who"
                >{@render dot(bidder.playerId)}<strong
                    >{session.getPlayerName(bidder.playerId)}</strong
                >{#if statuses[bidder.status]}<span class="muted">{statuses[bidder.status]}</span
                    >{/if}</span
            >
            <span class="what">
                {#if bidder.buyerIds.length}
                    {#each bidder.buyerIds as buyerId (buyerId)}<span
                            title={`${name(buyerId)}: up to ${money(limitOf(buyerId))}`}
                            >{@render token(buyerId)}</span
                        >{/each}
                    <strong>up to {money(bidder.ownsTarget ? bidder.limit : bidder.ceiling)}</strong
                    >
                {:else}
                    <span class="muted">{shortfall(bidder)}</span>
                {/if}
            </span>
            {#if bidder.ownsTarget && bidder.buyerIds.length}<span class="rule muted"
                    >Owner: {ownerRule}</span
                >{/if}
        </li>
    {/each}
</ul>
<button class="show-companies" onclick={() => (showingCompanies = true)}>Every company</button>

{#if showingCompanies}
    <ModalPanel
        label="What each company could pay"
        title="What each company could pay"
        closeLabel="Close company list"
        maxWidth="420px"
        onclose={() => (showingCompanies = false)}
    >
        <ul class="power companies">
            {#each power.buyers as buyer (buyer.companyId)}
                <li class:out={!buyer.reaches}>
                    <span class="who"
                        >{@render token(buyer.companyId)}<span class="company"
                            >{name(buyer.companyId)}</span
                        >{@render dot(buyer.playerId)}<span class="muted"
                            >{session.getPlayerName(buyer.playerId)}</span
                        ></span
                    >
                    <span class="what"
                        >{#if buyer.reaches}<strong>{limitText(buyer)}</strong>{:else}{limitText(
                                buyer
                            )}{/if}</span
                    >
                </li>
            {/each}
        </ul>
        <p class="note">Minimum bid {money(power.minimum)}</p>
    </ModalPanel>
{/if}

<style>
    .power {
        list-style: none;
        margin: 4px auto 0;
        padding: 0;
        max-width: 340px;
        text-align: left;
    }
    .companies {
        max-width: none;
        font-size: 13px;
    }
    .power li {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 8px;
        padding: 3px 6px;
        border-top: 1px solid var(--rail-shadow, #b9ac9940);
    }
    .power li:has(.rule) {
        flex-wrap: wrap;
        row-gap: 0;
    }
    .rule {
        flex-basis: 100%;
        padding-left: 14px;
        font-size: 12px;
    }
    .power li.current {
        background: var(--rail-highlight, #ffffff12);
    }
    .power li.out,
    .muted {
        color: var(--rail-muted, #887969);
    }
    .who,
    .what {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        white-space: nowrap;
        min-width: 0;
    }
    .company {
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .dot {
        flex: none;
        width: 9px;
        height: 9px;
        border-radius: 50%;
    }
    .token {
        display: inline-flex;
        flex: none;
    }
    .show-companies {
        display: block;
        height: 26px;
        margin: 6px auto 0;
        padding: 0 10px;
        border: 1px solid var(--rail-border, #c7b8a6);
        border-radius: 6px;
        background: var(--rail-surface, #fffdf8);
        color: var(--rail-text, #514536);
        font: inherit;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
    }
    .note {
        margin: 8px 0 0;
        color: var(--rail-muted, #887969);
        text-align: center;
    }
</style>

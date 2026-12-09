<script lang="ts">
    import type { EighteenXXSessionView } from '../session/eighteenXXSession.svelte.js'
    import PrivateCardAuction from '../auctions/PrivateCardAuction.svelte'
    import { cardBids, cardBidToggle, lotPrice } from '../auctions/privateCardAuction.js'
    import { privateCards } from './privateCards.js'
    import { pressesCardItself } from './cardPress.js'
    import './cardOpener.css'
    import { flip } from 'svelte/animate'
    import { prefersReducedMotion } from 'svelte/motion'
    import AuctionLotCard from '../auctions/AuctionLotCard.svelte'
    import CompanyToken from '../tokens/CompanyToken.svelte'
    import CompanyCardLayout from './CompanyCardLayout.svelte'
    let { session, wrap, wide }: { session: EighteenXXSessionView; wrap: boolean; wide: boolean } =
        $props()
    const money = $derived(session.presentation.money)
    const cards = $derived(privateCards(session, (id) => lotPrice(session, id)))
</script>

<CompanyCardLayout {wrap} {wide} label="Private companies">
    {#each cards as { company, held, tint, value, income, status, offSale, holdings } (company.id)}
        {@const bids = company.closed ? [] : cardBids(session, company.id)}
        {@const bidding = company.closed ? undefined : cardBidToggle(session, company.id)}
        <!-- A lot on sale shows its price and the sale's own controls, so it needs no "Not sold". -->
        {@const unsold = !company.closed && !offSale && lotPrice(session, company.id) === undefined}
        <!-- The Bid button is the keyboard path; a click elsewhere on the card is a shortcut. -->
        <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
        <article
            animate:flip={{
                duration: session.restoredSilently || prefersReducedMotion.current ? 0 : 200
            }}
            class:wide
            class:biddable={!!bidding}
            class:selected={bidding?.open}
            class:closed={company.closed}
            class:tinted={!!tint}
            style:--player-color={tint}
            aria-label={session.companyFullName(company.id)}
            onclick={(event) => {
                if (pressesCardItself(event)) bidding?.toggle()
            }}
        >
            <AuctionLotCard
                {session}
                id={company.id}
                name={session.companyFullName(company.id)}
                price={value}
                {income}
                description={company.description}
                tokens={session.privateCardTokens[company.id]}
            />
            {#if held || bids.length || unsold || offSale || status || bidding || holdings}<footer>
                    {#if held}<span class="owner"
                            >{#if held.kind === 'company' && session.mapView.stations[held.companyId]}<CompanyToken
                                    appearance={session.mapView.stations[held.companyId]}
                                    size={18}
                                />{/if}{session.ownerName(held)}</span
                        >{:else if bids.length}<ul aria-label="Bids">
                            {#each bids as bid (bid.playerId)}<li
                                    title={session.getPlayerName(bid.playerId)}
                                >
                                    <span
                                        class="dot"
                                        style:background={session.playerColorValue(bid.playerId)}
                                    ></span>{money(bid.amount)}
                                </li>{/each}
                        </ul>{:else if unsold}<span class="unsold">Not sold</span
                        >{:else if offSale}<span class="unsold">{offSale}</span>{/if}
                    {#if status}<span class="status">{status}</span>{/if}
                    {#if bidding}<button
                            type="button"
                            class="card-opener bid-opener"
                            aria-expanded={bidding.open}
                            aria-label={`${bidding.label} ${session.companyName(company.id)}`}
                            onclick={bidding.toggle}>{bidding.label}</button
                        >{/if}
                    {#if holdings}<small>{holdings}</small>{/if}
                </footer>{/if}
            <PrivateCardAuction {session} lotId={company.id} />
        </article>
    {/each}
</CompanyCardLayout>

<style>
    article {
        display: flex;
        flex-direction: column;
        width: 240px;
        max-width: 100%;
        border: 1px solid var(--rail-border, #c9baa5);
        border-radius: 8px;
        background: var(--rail-surface, #fffdf8);
        overflow: hidden;
    }
    article.biddable {
        cursor: pointer;
    }
    article.biddable:hover,
    article.selected {
        border-color: var(--rail-focus, #a87948);
    }
    .bid-opener {
        margin-left: auto;
    }
    article.wide {
        width: auto;
    }
    article :global(.private-card) {
        border: 0;
        border-radius: 0;
    }
    article.closed :global(.private-card) {
        color: var(--rail-muted, #887969);
        --rail-text: var(--rail-muted, #887969);
    }
    /* A closed private's card keeps no printed colour. */
    article.closed :global(.private-card header) {
        --rail-text: var(--rail-muted, #887969);
        background: var(--rail-surface-raised, #efe7db);
        color: var(--rail-muted, #887969);
    }
    footer {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 2px 10px;
        min-height: 18px;
        padding: 6px 12px;
        border-top: 1px solid var(--rail-border, #c9baa5);
        color: var(--rail-text, #514538);
        font-size: 13px;
        line-height: 18px;
    }
    .tinted footer {
        background: color-mix(
            in srgb,
            var(--player-color) var(--player-tint, 15%),
            var(--rail-surface, #222c37)
        );
    }
    .owner {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-weight: 600;
    }
    .unsold,
    .status,
    small {
        color: var(--rail-muted, #887969);
        font-size: 12px;
    }
    .status {
        margin-left: auto;
    }
    small {
        flex-basis: 100%;
    }
    ul {
        display: flex;
        flex-wrap: wrap;
        gap: 2px 12px;
        margin: 0;
        padding: 0;
        list-style: none;
    }
    .dot {
        display: inline-block;
        width: 9px;
        height: 9px;
        margin-right: 5px;
        border-radius: 50%;
    }
</style>

<script lang="ts">
    import type { EighteenXXSessionView } from '../session/eighteenXXSession.svelte.js'
    import { descendingLotDetail } from './auctionLotDetails.js'
    import PrivateDescription from '../privates/PrivateDescription.svelte'
    import CompanyToken from '../tokens/CompanyToken.svelte'
    import PlaceText from '../places/PlaceText.svelte'
    import './auctionLotTable.css'
    import AuctionTurnLayout from './AuctionTurnLayout.svelte'
    import AuctionPlayers from './AuctionPlayers.svelte'
    import { auctionSummaryPlayers } from './auctionSummary.js'

    let { session }: { session: EighteenXXSessionView } = $props()
    const money = $derived(session.presentation.money)
    const sale = $derived(session.descendingSale)
    const lots = $derived(
        sale.lots.map((lot) => ({ ...lot, detail: descendingLotDetail(session, lot.id) }))
    )
    const playerId = $derived(sale.playerId)
    const showsIncome = $derived(
        !session.presentation.privatesWithoutIncome &&
            lots.some((lot) => lot.detail.company.revenue > 0)
    )
    const passed = $derived(auctionSummaryPlayers(session, sale.passedPlayerIds))
    const sold = $derived(
        sale.awards.map((award) => ({
            award,
            name: session.lotName(descendingLotDetail(session, award.lotId)),
            buyer: auctionSummaryPlayers(session, [award.playerId])
        }))
    )
</script>

<section class="centered-panel" aria-label="Private sale">
    <AuctionTurnLayout turn={playerId ? turn : undefined}>
        {#snippet content()}
            <table class="auction-lot-table">
                <thead
                    ><tr
                        ><th>Private</th>{#if showsIncome}<th class="amount">Income</th>{/if}<th
                            class="amount">Price</th
                        >{#if sale.ownTurn}<th><span class="sr-only">Actions</span></th>{/if}</tr
                    ></thead
                >
                <tbody>
                    {#each lots as lot (lot.id)}
                        <tr data-private-description-row>
                            <th scope="row"
                                ><div class="identity">
                                    {#if lot.detail.token}<CompanyToken
                                            appearance={lot.detail.token}
                                            size={26}
                                        />
                                    {:else}<span class="private-icon" aria-hidden="true"
                                            >{session.lotInitials(lot.detail)}</span
                                        >{/if}
                                    <span class="lot-name">
                                        <PrivateDescription
                                            {money}
                                            phaseColors={session.presentation.phaseColors}
                                            tokens={lot.detail.cardTokens}
                                            imageUrl={session.publishedCardImage(lot.id)}
                                            plate={session.publishedCardPlate(lot.id)}
                                            shortName={session.lotName(lot.detail)}
                                            fullName={lot.detail.name}
                                            description={lot.detail.company.description}
                                            value={lot.price}
                                            income={showsIncome
                                                ? lot.detail.company.revenue
                                                : undefined}
                                        />
                                        {#if lot.detail.company.description}<span class="power"
                                                ><PlaceText
                                                    text={lot.detail.company.description}
                                                /></span
                                            >{/if}
                                    </span>
                                </div></th
                            >
                            {#if showsIncome}<td class="amount income"
                                    >{money(lot.detail.company.revenue)} <small>/ OR</small></td
                                >{/if}
                            <td class="amount price">
                                <span class="value">{money(lot.price)}</span>
                                <small
                                    >{#if lot.atFloor}floor{:else}floor {money(
                                            lot.floor
                                        )}{/if}</small
                                >
                            </td>
                            {#if sale.ownTurn}<td class="choices" data-description-exclude>
                                    <button
                                        class="buy"
                                        aria-label={`Buy ${session.lotName(lot.detail)} for ${money(lot.price)}`}
                                        disabled={!sale.canBuy(lot.id)}
                                        onclick={() => sale.buy(lot.id)}>Buy</button
                                    >
                                    <button
                                        aria-label={`Lower ${session.lotName(lot.detail)} to ${money(lot.loweredPrice)}`}
                                        disabled={!sale.canLower(lot.id)}
                                        onclick={() => sale.lower(lot.id)}
                                        >−{money(
                                            lot.price - lot.loweredPrice || sale.reduction
                                        )}</button
                                    >
                                </td>{/if}
                        </tr>
                    {/each}
                </tbody>
            </table>
        {/snippet}
    </AuctionTurnLayout>
</section>

{#snippet turn()}
    {#if playerId}<div class="summary">
            <span
                ><AuctionPlayers
                    players={auctionSummaryPlayers(session, [playerId])}
                    emphasis={false}
                /> has <strong>{money(sale.playerCash)}</strong></span
            >
            <span class="rule"
                >Buy a private at its price, or lower one by {money(sale.reduction)} to its floor.</span
            >
            {#if passed.length}<span
                    >Passed: <AuctionPlayers players={passed} emphasis={false} /></span
                >{/if}
            {#if sold.length}<span class="rule"
                    >If everyone passes, the sold privates pay their income.</span
                >{/if}
            {#if sold.length}<ul class="sold" aria-label="Sold privates">
                    {#each sold as entry (entry.award.lotId)}<li>
                            <span>{entry.name}</span>
                            <AuctionPlayers players={entry.buyer} emphasis={false} />
                            <span class="paid">{money(entry.award.price)}</span>
                        </li>{/each}
                </ul>{/if}
        </div>{/if}
    {#if sale.ownTurn && sale.passOffered}
        <button class="pass action-button" disabled={!sale.canPass} onclick={() => sale.pass()}
            >Pass</button
        >
    {/if}
{/snippet}

<style>
    section {
        width: 100%;
    }
    table {
        flex: 0 1 620px;
        margin-inline: 0;
    }
    .lot-name {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 2px;
    }
    .power {
        display: -webkit-box;
        -webkit-box-orient: vertical;
        -webkit-line-clamp: 2;
        line-clamp: 2;
        overflow: hidden;
        max-width: 24rem;
        font-size: 11px;
        font-weight: 400;
        line-height: 1.35;
        text-align: left;
        color: var(--rail-muted, #887969);
    }
    .price {
        display: table-cell;
    }
    .price .value {
        display: block;
        font-size: 14px;
    }
    .choices {
        width: 1%;
        white-space: nowrap;
        padding-right: 0;
    }
    .choices button {
        min-width: 44px;
        height: 28px;
        padding: 0 9px;
        border: 1px solid var(--rail-border, #a99983);
        border-radius: 5px;
        background: var(--rail-surface, #fffdf8);
        color: var(--rail-text, #514538);
        font: inherit;
        font-size: 12px;
        font-variant-numeric: tabular-nums;
        cursor: pointer;
    }
    .choices button + button {
        margin-left: 4px;
    }
    .choices .buy {
        font-weight: 650;
    }
    .choices button:hover:enabled {
        background: var(--rail-surface-raised, #eee5d8);
        border-color: var(--rail-focus, #796047);
    }
    .choices button:focus-visible {
        outline: 2px solid var(--rail-focus, #796047);
        outline-offset: 2px;
    }
    .choices button:disabled {
        opacity: 0.4;
        cursor: default;
    }
    .summary {
        display: flex;
        flex-direction: column;
        align-items: inherit;
        gap: 4px;
        color: var(--rail-text, #786550);
        font-size: 12px;
        line-height: 1.3;
    }
    .rule {
        color: var(--rail-muted, #887969);
        font-size: 11px;
    }
    .sold {
        display: grid;
        grid-template-columns: auto auto auto;
        gap: 2px 8px;
        margin: 2px 0 0;
        padding: 0;
        list-style: none;
        font-size: 11px;
    }
    .sold li {
        display: contents;
    }
    .paid {
        text-align: right;
        font-variant-numeric: tabular-nums;
    }
    .pass {
        height: 32px;
        padding: 0 22px;
        border: 1px solid var(--rail-border, #c7b8a6);
        border-radius: 6px;
        font-weight: 600;
        cursor: pointer;
    }
    .pass:disabled {
        opacity: 0.35;
        cursor: default;
    }
    @container auction-turn (max-width: 719px) {
        table {
            flex: none;
        }
    }
    @container auction-turn (max-width: 420px) {
        .income small {
            display: none;
        }
        .power {
            -webkit-line-clamp: 3;
            line-clamp: 3;
        }
        .amount {
            padding-inline: 4px;
        }
        .private-icon {
            display: none;
        }
        .choices button {
            min-width: 36px;
            padding: 0 6px;
        }
    }
</style>

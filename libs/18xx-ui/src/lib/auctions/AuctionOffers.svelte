<script lang="ts">
    import { assertExists } from '@tabletop/common'
    import type { EighteenXXSessionView } from '../session/eighteenXXSession.svelte.js'
    import { auctionLotDetails } from './auctionLotDetails.js'
    import PrivateDescription from '../privates/PrivateDescription.svelte'
    import CompanyToken from '../tokens/CompanyToken.svelte'
    import './auctionLotTable.css'

    let {
        session,
        lotInfo,
        onFocus
    }: {
        session: EighteenXXSessionView
        lotInfo: (id: string) => { locationId?: string; description: string }
        onFocus: (locationId: string) => void
    } = $props()
    const money = $derived(session.presentation.money)
    const model = $derived.by(() => {
        assertExists(session.offers.model, 'Auction offers require an offer auction')
        return session.offers.model
    })
    const lots = $derived(auctionLotDetails(session, model.offerIds))
</script>

<section class="centered-panel" aria-label="Auction offers">
    <table class="auction-lot-table">
        <thead
            ><tr
                >{#if session.offers.ownTurn}<th><span class="sr-only">Action</span></th>{/if}<th
                    >Private / share</th
                ><th class="amount">Income</th><th class="amount">Value</th></tr
            ></thead
        >
        <tbody>
            {#each lots as lot (lot.id)}
                {@const info = lotInfo(lot.id)}
                {@const token = lot.token}
                <tr data-private-description-row>
                    {#if session.offers.ownTurn}<td class="action"
                            ><button
                                data-description-exclude
                                aria-label={`Offer ${session.lotName(lot)}`}
                                disabled={!session.offers.canAct ||
                                    !session.myPlayer ||
                                    !model.canOffer(session.myPlayer.id, lot.id)}
                                onclick={() => session.offers.offerLot(lot.id)}>Offer</button
                            ></td
                        >{/if}

                    <th scope="row"
                        ><div class="identity">
                            <button
                                class="lot-icon"
                                data-description-exclude={info.locationId ? true : undefined}
                                aria-label={info.locationId
                                    ? `Show ${session.lotName(lot)} on map`
                                    : session.lotName(lot)}
                                onclick={() => {
                                    if (info.locationId) onFocus(info.locationId)
                                }}
                            >
                                {#if token}<CompanyToken appearance={token} size={26} />
                                {:else}<span class="private-icon" aria-hidden="true"
                                        >{session.lotInitials(lot)}</span
                                    >{/if}
                            </button>
                            <PrivateDescription
                                {money}
                                phaseColors={session.presentation.phaseColors}
                                tokens={lot.cardTokens}
                                color={session.privateCardColor(lot.id)}
                                imageUrl={session.publishedCardImage(lot.id)}
                                plate={session.publishedCardPlate(lot.id)}
                                shortName={session.lotName(lot)}
                                fullName={lot.name}
                                description={info.description}
                                value={lot.price}
                                income={session.presentation.privatesWithoutIncome
                                    ? undefined
                                    : lot.company?.revenue}
                            />
                        </div></th
                    >
                    <td class="amount income"
                        >{#if lot.company}{money(lot.company.revenue)}<small>
                                / OR</small
                            >{:else}—{/if}</td
                    >
                    <td class="amount value">{money(lot.price)}</td>
                </tr>
            {/each}
        </tbody>
    </table>
</section>

<style>
    section {
        width: 100%;
    }
    .lot-icon {
        display: flex;
        align-items: center;
        width: 26px;
        height: 26px;
        padding: 0;
        border: 0;
        background: transparent;
        color: inherit;
        font-family: inherit;
        flex: 0 0 26px;
        cursor: pointer;
    }
    .lot-icon:hover:enabled {
        background: var(--rail-surface-raised, #eee5d8);
    }
    .lot-icon:focus-visible {
        outline: 2px solid var(--rail-focus, #796047);
        outline-offset: 2px;
    }
</style>

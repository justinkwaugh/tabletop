<script lang="ts">
    import { totalGoods, type GoodCounts } from '@tabletop/antiquity'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import GoodsRow from './GoodsRow.svelte'
    import ListSection from './ListSection.svelte'
    import TradeSlip from './TradeSlip.svelte'
    import Who from './Who.svelte'

    const session = getGameSession()
    const { market } = session
</script>

{#snippet amount(goods: GoodCounts)}
    {#if totalGoods(goods) > 0}<GoodsRow {goods} size={28} />{:else}nothing{/if}
{/snippet}

{#if market.offersToMe.length + market.myOffers.length > 0}
    <ListSection title="Offers">
        <div class="offers">
            {#each market.offersToMe as offer (offer.id)}
                {@const problem = market.acceptProblem(offer)}
                <TradeSlip>
                    {#snippet head()}<Who playerId={offer.fromId} /> offers{/snippet}
                    {#snippet give()}{@render amount(offer.take)}{/snippet}
                    {#snippet get()}{@render amount(offer.give)}{/snippet}
                    {#snippet foot()}
                        {#if problem}<span class="note problem">{problem}</span>
                        {:else if market.sendsMan(offer)}<span class="note"
                                >Accepting sends a man to your Market</span
                            >{/if}
                        <button
                            type="button"
                            class="aq-button"
                            disabled={session.busy}
                            onclick={() => market.decline(offer)}>Decline</button
                        >
                        {#if !problem}
                            <button
                                type="button"
                                class="aq-button go"
                                disabled={session.busy}
                                onclick={() => market.accept(offer)}>Accept</button
                            >
                        {/if}
                    {/snippet}
                </TradeSlip>
            {/each}
            {#each market.myOffers as offer (offer.id)}
                <TradeSlip>
                    {#snippet head()}Your offer to <Who playerId={offer.toId} />{/snippet}
                    {#snippet give()}{@render amount(offer.give)}{/snippet}
                    {#snippet get()}{@render amount(offer.take)}{/snippet}
                    {#snippet foot()}
                        <span class="note">Not answered yet</span>
                        <button
                            type="button"
                            class="aq-button"
                            disabled={session.busy}
                            onclick={() => market.withdraw(offer)}>Withdraw</button
                        >
                    {/snippet}
                </TradeSlip>
            {/each}
        </div>
    </ListSection>
{/if}

<style>
    .offers {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding-top: 8px;
    }

    .note {
        flex: 1 1 130px;
        font-size: 14.5px;
        line-height: 1.15;
    }

    .problem {
        font-weight: 700;
        color: var(--aq-rubric);
    }

    /* Beside its panel, on a phone on its side. */
    @container stage (width < 340px) {
        .note {
            flex-basis: 100%;
        }
    }

    @container offers (height < 205px) {
        .note {
            flex-basis: 100px;
        }

        .offers {
            flex-direction: row;
            align-items: flex-start;
            padding: 0;
        }

        .offers > :global(*) {
            flex: none;
            width: 312px;
        }
    }
</style>

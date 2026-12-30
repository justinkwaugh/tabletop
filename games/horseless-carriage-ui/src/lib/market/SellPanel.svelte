<script lang="ts">
    import { stationName, totalVehicles, type DealerOutlook } from '@tabletop/horseless-carriage'
    import BeltGroup from '$lib/components/BeltGroup.svelte'
    import Step from '$lib/components/Step.svelte'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import DealerPlate from '$lib/pieces/DealerPlate.svelte'
    import { vehicleWords } from '$lib/words/counted.js'

    const session = getGameSession()
    const { sales } = session
    const brand = $derived((session.me ?? session.host).brand)

    const prompt = $derived.by(() => {
        const { offer, dealer, able } = sales
        const name = dealer && stationName(dealer.brochure.type, brand)
        if (offer) {
            if (sales.sellsLast) return `This sells everything ${name} has left this year.`
            return sales.laterWorth > 0
                ? `For the rest of the year, ${name} can only sell inside this window: up to $${sales.laterWorth} more.`
                : 'The window stays here for the rest of the year. There are no other buyers in it.'
        }
        if (name) return `Choose a niche for ${name} to sell in.`
        return able.length > 1
            ? 'Choose a niche to sell in, or choose a dealership first.'
            : 'Choose a niche to sell in.'
    })

    const canSell = ({ brochure }: DealerOutlook) =>
        sales.able.some((able) => able.brochure.dealerId === brochure.dealerId)

    function note(outlook: DealerOutlook): string | undefined {
        if (totalVehicles(outlook.stock) === 0) return 'Sold out'
        return canSell(outlook) ? undefined : 'No buyers'
    }
</script>

<Step headline={['Sell', 'your', 'cars']} short="Sell cars" {prompt}>
    {#snippet buttons()}
        {#if sales.choices.length > 1}
            <button type="button" class="hc-button" onclick={() => sales.shiftWindow()}
                ><span>Other window</span>{#if sales.choice >= 0}<span class="which"
                        >{sales.choice + 1} of {sales.choices.length}</span
                    >{/if}</button
            >
        {/if}
        <button
            type="button"
            class="hc-button go"
            disabled={!sales.offer || session.busy}
            onclick={() => sales.sell()}
            >{#if sales.offer}<span
                    >Sell {session.compact
                        ? `${totalVehicles(sales.offer.sold)} for`
                        : vehicleWords(sales.offer.sold)}</span
                ><b>${sales.offer.earned}</b>{:else}Sell{/if}</button
        >
    {/snippet}
    {#snippet belt()}
        <BeltGroup title="Your dealerships">
            {#each sales.outlooks as outlook (outlook.brochure.dealerId)}
                {@const { brochure, stock } = outlook}
                {@const chosen = sales.dealer?.brochure.dealerId === brochure.dealerId}
                <button
                    type="button"
                    class="dealer"
                    class:chosen
                    disabled={!canSell(outlook)}
                    aria-pressed={chosen}
                    onclick={() => sales.chooseDealer(brochure.dealerId)}
                    ><DealerPlate
                        {brochure}
                        {stock}
                        playerId={(session.me ?? session.host).playerId}
                        note={note(outlook)}
                    /></button
                >
            {/each}
        </BeltGroup>
    {/snippet}
</Step>

<style>
    .dealer {
        flex: none;
        border-radius: 6px;
    }

    .dealer.chosen,
    .dealer:focus-visible {
        outline: 4px solid var(--hc-pick);
    }

    .dealer:disabled {
        opacity: 0.5;
    }

    .which {
        opacity: 0.62;
    }

    b {
        font-family: var(--hc-display);
        font-size: 1.12em;
        font-weight: 400;
    }

    @media (hover: hover) {
        .dealer:not(:disabled, .chosen):hover {
            outline: 3px solid var(--hc-on-belt);
        }
    }
</style>

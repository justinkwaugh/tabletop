<script lang="ts">
    import { CRAFTSMEN, PRICES, PricingRight } from '@tabletop/great-zimbabwe'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Cattle from '../Cattle.svelte'
    import PowerNote from '../cards/PowerNote.svelte'

    const session = getGameSession()
    const anyWay = $derived(session.pricing === PricingRight.Any)
</script>

<div class="prices" data-testid="gz-prices">
    <p class="prompt">
        {#if anyWay}
            {#each session.priceNotes as note (note.key)}
                <PowerNote {note} />
            {/each}
        {:else}
            Prices only go up, and raising them is your craftsmen action for the turn.
        {/if}
    </p>
    <ul>
        {#each session.priceChoices as choice (choice.cardId)}
            <li>
                <span class="good">{CRAFTSMEN[choice.type].good}</span>
                <span class="options">
                    {#each PRICES as price (price)}
                        <button
                            type="button"
                            class="gz-button quiet"
                            class:on={choice.chosen === price}
                            disabled={!choice.allowed.includes(price)}
                            aria-pressed={choice.chosen === price}
                            onclick={() => session.choosePrice(choice.cardId, price)}
                            ><Cattle count={price} /></button
                        >
                    {/each}
                </span>
            </li>
        {/each}
    </ul>
    <button
        type="button"
        class="gz-button"
        disabled={!session.canAct || session.priceChanges.length === 0}
        onclick={() => session.setPrices()}>Confirm prices</button
    >
</div>

<style>
    .prices {
        display: flex;
        flex-direction: column;
        gap: 6px;
        align-items: flex-start;
    }
    .prompt {
        margin: 0;
        font-size: 13px;
        color: var(--gz-bone-dim);
    }
    ul {
        display: flex;
        flex-wrap: wrap;
        gap: 6px 16px;
        margin: 0;
        padding: 0;
        list-style: none;
    }
    li {
        display: flex;
        align-items: center;
        gap: 8px;
    }
    .good {
        font-size: 13.5px;
        font-weight: 700;
    }
    .options {
        display: inline-flex;
        gap: 4px;
    }
    .options .gz-button {
        min-height: 32px;
        padding: 3px 10px;
    }
</style>

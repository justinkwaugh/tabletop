<script lang="ts">
    import { CRAFTSMEN, PricingRight } from '@tabletop/great-zimbabwe'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { craftsmanArt } from '$lib/utils/art.js'
    import PowerNote from '../cards/PowerNote.svelte'
    import PriceSlide from './PriceSlide.svelte'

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
                <span class="good">
                    <img src={craftsmanArt(choice.type, false)} alt="" />
                    {CRAFTSMEN[choice.type].good}
                </span>
                <PriceSlide
                    name="gz-price-{choice.cardId}"
                    label="Price of {CRAFTSMEN[choice.type].good.toLowerCase()}"
                    chosen={choice.chosen}
                    allowed={choice.allowed}
                    onchoose={(price) => session.choosePrice(choice.cardId, price)}
                />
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
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 13.5px;
        font-weight: 700;
    }
    .good img {
        height: 42px;
        width: auto;
        border-radius: 2px;
    }
</style>

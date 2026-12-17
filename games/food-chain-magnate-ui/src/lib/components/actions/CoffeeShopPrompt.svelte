<script lang="ts">
    import { COFFEE_SHOP_RANGE } from '@tabletop/food-chain-magnate'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    const session = getGameSession()
    const shop = $derived(session.coffeeShop)
    const moving = $derived(session.coffeeShopsLeft === 0)
    const placed = $derived(session.ghost?.kind === 'coffee-shop')
</script>

{#if shop}
    <p class="fc-prompt">
        {#if !session.coffeeShopPossible}
            <span class="fc-warn">No square on the map can take a coffee shop.</span>
        {:else if placed}
            {moving ? 'The shop moves here.' : 'The coffee shop opens here.'}
        {:else if moving && !session.movingShop}
            All your coffee shops are open: choose one on the map to move.
        {:else if shop.ranged}
            Choose a marked square beside a road, within {COFFEE_SHOP_RANGE} tile borders by road of your
            restaurants and coffee shops.
        {:else}
            Choose a marked square beside a road, anywhere in town.
        {/if}
        <span class="fc-soft rule">Only one coffee shop per map tile.</span>
    </p>
{/if}

<style>
    .fc-prompt {
        margin: 0;
    }
    .rule {
        display: block;
        font-size: 13px;
    }
</style>

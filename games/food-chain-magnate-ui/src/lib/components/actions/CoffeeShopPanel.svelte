<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import CoffeeShopPrompt from './CoffeeShopPrompt.svelte'

    const session = getGameSession()
    const moving = $derived(session.coffeeShopsLeft === 0)
</script>

<div class="fc-panel">
    <p class="fc-prompt lead">
        <span class="fc-label">Milestone</span>
        First coffee sold: you open a coffee shop.
    </p>
    <CoffeeShopPrompt />
    <div class="fc-row">
        <button
            type="button"
            class="fc-button"
            disabled={!session.canAct || session.ghost?.kind !== 'coffee-shop'}
            onclick={() => session.openCoffeeShop()}
            >{moving ? 'Move coffee shop' : 'Open coffee shop'}</button
        >
        <button
            type="button"
            class="fc-button quiet"
            disabled={!session.canAct}
            onclick={() => session.passCoffeeShop()}>Pass</button
        >
    </div>
</div>

<style>
    .lead {
        margin: 0;
    }
    .lead .fc-label {
        margin-right: 8px;
    }
</style>

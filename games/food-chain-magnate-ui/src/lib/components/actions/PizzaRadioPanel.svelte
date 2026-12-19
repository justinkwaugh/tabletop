<script lang="ts">
    import { PIZZA_RADIO_TURNS, houseName } from '@tabletop/food-chain-magnate'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import AdvertiseStep from './AdvertiseStep.svelte'

    const session = getGameSession()
    const house = $derived(session.radioHouse)
    const left = $derived(session.gameState.pizzaRadios.length)
</script>

<div class="fc-panel">
    <p class="fc-prompt lead">
        <span class="fc-label">Milestone</span>
        {#if house !== undefined}
            First pizza sold: a pizza radio goes on the map tile of {houseName(house)}, for
            {PIZZA_RADIO_TURNS} turns.
        {/if}
        {#if left > 1}
            <span class="fc-soft">{left - 1} more to place after this one.</span>
        {/if}
    </p>
    <AdvertiseStep />
    <div class="fc-row">
        <button
            type="button"
            class="fc-button"
            disabled={!session.canAct || session.ghost === undefined}
            onclick={() => session.startCampaign()}>Place radio</button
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

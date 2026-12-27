<script lang="ts">
    import { FLIER_SIZE, getGoodsFlights } from '$lib/animators/goodsFlights.svelte.js'
    import GoodToken from './GoodToken.svelte'

    const flights = getGoodsFlights()
</script>

{#each flights.fliers as { id, good } (id)}
    <div class="flier" aria-hidden="true" {@attach flights.flier(id)}>
        <GoodToken {good} size={FLIER_SIZE} />
    </div>
{/each}

<style>
    .flier {
        position: fixed;
        z-index: 40;
        top: -15px;
        left: -15px;
        width: 30px;
        height: 30px;
        line-height: 0;
        opacity: 0;
        pointer-events: none;
    }
</style>

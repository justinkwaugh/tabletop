<script lang="ts">
    import type { HydratedAntiquityPlayerState } from '@tabletop/antiquity'
    import { SQUARE } from '$lib/city/pieceShape.js'
    import PlainCity from './PlainCity.svelte'

    let { player }: { player: HydratedAntiquityPlayerState } = $props()

    const cities = $derived(player.cities.cities)
</script>

<span class="minis" class:several={cities.length > 1}>
    {#each cities as city (city.id)}
        <svg viewBox="0 0 {city.size * SQUARE} {city.size * SQUARE}" aria-hidden="true"
            ><PlainCity {city} {player} /></svg
        >
    {/each}
</span>

<style>
    .minis {
        display: grid;
        flex: none;
        grid-template-columns: 1fr;
        align-content: start;
        gap: 5px;
        width: 90px;
        height: 90px;
    }

    .several {
        grid-template-columns: 1fr 1fr;
    }

    svg {
        display: block;
        width: 100%;
    }
</style>

<script lang="ts">
    import type { Building } from '@tabletop/roads-and-boats'
    import { buildingArt } from '$lib/images/art.js'
    import { buildingBody } from '$lib/pieces/buildingBody.js'
    import OreLeft from './OreLeft.svelte'

    let { building, x, y, size }: { building: Building; x: number; y: number; size: number } =
        $props()

    const { width, height } = $derived(buildingBody(building, size))
    const left = $derived(x - width / 2)
    const top = $derived(y - height / 2)
</script>

<rect class="shadow" x={left + 6} y={top + 7} {width} {height} rx="4"></rect>
<image href={buildingArt(building)} x={left} y={top} {width} height={width}></image>
<rect class="rim" x={left} y={top} {width} {height} rx="3"></rect>
{#if building.ore}
    <OreLeft ore={building.ore} x={left} y={top + width} {width} height={height - width} />
{/if}
{#if building.strengthened}
    <path class="proof" d="M{left - 7} {top - 7}h{width + 14}v{height + 14}h{-width - 14}Z"></path>
{/if}

<style>
    .shadow {
        fill: #1d1713;
        fill-opacity: 0.5;
    }

    .rim {
        fill: none;
        stroke: #1d1713;
        stroke-width: 6;
    }

    .proof {
        fill: none;
        stroke: #d9d4c8;
        stroke-width: 7;
        stroke-dasharray: 16 5;
    }
</style>

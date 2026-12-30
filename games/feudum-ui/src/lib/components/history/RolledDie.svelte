<script lang="ts">
    import type { RegionId } from '@tabletop/feudum'
    import { dieNumber, pipsOf } from '$lib/utils/diePips.js'

    /** R-4.11.1 */
    let { region, size }: { region: RegionId; size: number } = $props()

    let pips = $derived(pipsOf(dieNumber(region), 6.5))
</script>

<span
    class="die"
    style:width="{size}px"
    style:height="{size}px"
    style:background="var(--feudum-terrain-{region})"
    data-die={region}
>
    <svg width={size * 0.86} height={size * 0.86} viewBox="-12 -12 24 24" aria-hidden="true">
        {#each pips as { x, y } (`${x},${y}`)}
            <circle cx={x} cy={y} r="2.6" fill="var(--feudum-text)"></circle>
        {/each}
    </svg>
</span>

<style>
    .die {
        display: grid;
        border: 1.5px solid var(--feudum-text);
        border-radius: 5px;
        place-items: center;
    }
</style>

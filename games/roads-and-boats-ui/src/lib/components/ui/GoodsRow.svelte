<script lang="ts">
    import type { Goods } from '@tabletop/roads-and-boats'
    import GoodTile from './GoodTile.svelte'

    let { goods, size = 24 }: { goods: Goods; size?: number } = $props()
</script>

<span class="row" style:--size="{size}px">
    {#each goods as { good, count } (good)}
        {#each { length: Math.min(count, 3) === count ? count : 1 } as _, index (index)}
            <GoodTile {good} count={count > 3 ? count : 1} {size} />
        {/each}
    {/each}
</span>

<style>
    .row {
        display: inline-flex;
        flex-wrap: wrap;
        gap: max(2px, calc(var(--size) * 0.12));
        vertical-align: middle;
    }
</style>

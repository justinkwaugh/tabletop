<script lang="ts">
    import type { Ingredient } from '@tabletop/roads-and-boats'
    import { goodsOf } from '@tabletop/roads-and-boats'
    import GoodTile from '../ui/GoodTile.svelte'
    import Price from '../ui/Price.svelte'

    let { inputs }: { inputs: readonly Ingredient[] } = $props()
</script>

{#each inputs as { goods, count }, index (index)}
    {#if goods.length === 1}
        <Price cost={goodsOf({ [goods[0]]: count })} size={20} />
    {:else}
        <span class="any"
            >{count > 1 ? `any ${count} of` : 'one of'}
            {#each goods as good (good)}<GoodTile {good} size={20} flat />{/each}</span
        >
    {/if}
{/each}

<style>
    .any {
        display: inline-flex;
        gap: 4px;
        align-items: center;
    }
</style>

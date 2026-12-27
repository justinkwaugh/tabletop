<script lang="ts">
    import { GOODS, type GoodCounts } from '@tabletop/antiquity'
    import GoodToken from './GoodToken.svelte'

    let { goods, size = 22 }: { goods: GoodCounts; size?: number } = $props()

    const shown = $derived(GOODS.filter((good) => goods[good] > 0))
</script>

<span class="goods">
    {#each shown as good (good)}
        <span class="some"
            ><GoodToken {good} {size} />{#if goods[good] > 1}<b>{goods[good]}</b>{/if}</span
        >
    {/each}
</span>

<style>
    .goods {
        display: inline-flex;
        flex-wrap: wrap;
        gap: 3px 6px;
        vertical-align: middle;
    }

    .some {
        display: inline-flex;
        align-items: center;
        gap: 3px;
    }
</style>

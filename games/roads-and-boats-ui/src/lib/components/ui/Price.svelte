<script lang="ts">
    import type { Goods } from '@tabletop/roads-and-boats'
    import { goodArt } from '$lib/images/art.js'
    import { goodsWords } from '$lib/words/goodWords.js'

    let { cost, size = 18 }: { cost: Goods; size?: number } = $props()
</script>

<span class="price" style:--size="{size}px" role="img" aria-label={goodsWords(cost)}>
    {#each cost as { good, count } (good)}<span class="one"
            >{count}<img src={goodArt(good)} alt="" /></span
        >{/each}
</span>

<style>
    .price {
        display: inline-flex;
        flex: none;
        gap: calc(var(--size) * 0.3);
        font: 900 var(--size) / 1 var(--rb-cut);
    }

    .one {
        display: inline-flex;
        align-items: center;
        gap: 2px;
    }

    img {
        width: var(--size);
        max-width: none;
        height: var(--size);
        border: 1px solid var(--rb-ink);
        border-radius: 2px;
    }
</style>

<script lang="ts">
    import type { Good } from '@tabletop/roads-and-boats'
    import { goodArt } from '$lib/images/art.js'
    import { countedGood, goodName } from '$lib/words/goodWords.js'

    let {
        good,
        count = 1,
        size = 44,
        flat = false
    }: { good: Good; count?: number; size?: number; flat?: boolean } = $props()
</script>

<span class="tile" class:flat class:stack={count > 1} style:--size="{size}px">
    <img src={goodArt(good)} alt={count > 1 ? countedGood(good, count) : goodName(good)} />
    {#if count > 1}<b aria-hidden="true">{count}</b>{/if}
</span>

<style>
    .tile {
        --rim: clamp(1.5px, calc(var(--size) * 0.045), 2px);
        --deep: calc(var(--size) * 0.068);
        position: relative;
        display: inline-block;
        flex: none;
        width: var(--size);
        height: var(--size);
        vertical-align: middle;
    }

    img {
        display: block;
        width: 100%;
        height: 100%;
        border: var(--rim) solid var(--rb-ink);
        border-radius: calc(var(--size) * 0.09);
        background: #fff;
        box-shadow:
            calc(var(--deep) * 0.66) var(--deep) 0 -1px var(--rb-board-low),
            calc(var(--deep) * 0.66) var(--deep) 0 0.5px var(--rb-ink);
    }

    .stack img {
        box-shadow:
            calc(var(--deep) * 0.33) calc(var(--deep) * 0.66) 0 -1px var(--rb-board-low),
            calc(var(--deep) * 0.33) calc(var(--deep) * 0.66) 0 0.5px var(--rb-ink),
            var(--deep) calc(var(--deep) * 1.66) 0 -1px var(--rb-board-low),
            var(--deep) calc(var(--deep) * 1.66) 0 0.5px var(--rb-ink);
    }

    .flat img {
        box-shadow: none;
    }

    b {
        position: absolute;
        right: calc(var(--size) * -0.11);
        bottom: calc(var(--size) * -0.18);
        font-family: var(--rb-cut);
        font-size: calc(var(--size) * 0.57);
        font-weight: 900;
        line-height: 1;
        color: #fff;
        paint-order: stroke;
        -webkit-text-stroke: calc(var(--size) * 0.136) var(--rb-ink);
    }
</style>

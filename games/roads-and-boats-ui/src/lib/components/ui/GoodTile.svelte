<script lang="ts">
    import type { Good } from '@tabletop/roads-and-boats'
    import { goodArt } from '$lib/images/art.js'
    import { countedGood, goodName } from '$lib/words/goodWords.js'

    let {
        good,
        count = 1,
        size = 44,
        flat = false,
        ringed = false
    }: {
        good: Good
        count?: number
        size?: number
        flat?: boolean
        ringed?: boolean
    } = $props()
</script>

<span class="tile" class:flat class:stack={count > 1} class:ringed style:--size="{size}px">
    <img src={goodArt(good)} alt={count > 1 ? countedGood(good, count) : goodName(good)} />
    {#if count > 1}<b aria-hidden="true">{count}</b>{/if}
</span>

<style>
    .tile {
        --rim: clamp(1.5px, calc(var(--size) * 0.045), 2px);
        --deep: calc(var(--size) * 0.068);
        --right: calc(var(--deep) * 0.66);
        --down: var(--deep);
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
            var(--right) var(--down) 0 -1px var(--rb-board-low),
            var(--right) var(--down) 0 0.5px var(--rb-ink);
    }

    .stack {
        --right: var(--deep);
        --down: calc(var(--deep) * 1.66);
    }

    .stack img {
        box-shadow:
            calc(var(--deep) * 0.33) calc(var(--deep) * 0.66) 0 -1px var(--rb-board-low),
            calc(var(--deep) * 0.33) calc(var(--deep) * 0.66) 0 0.5px var(--rb-ink),
            var(--right) var(--down) 0 -1px var(--rb-board-low),
            var(--right) var(--down) 0 0.5px var(--rb-ink);
    }

    .flat img {
        box-shadow: none;
    }

    /* The ring goes round the tile and all that lies under it. */
    .ringed {
        isolation: isolate;
    }

    .ringed::before,
    .ringed::after {
        content: '';
        position: absolute;
        z-index: -1;
        inset: calc(-1 * var(--grow));
        border-radius: calc(var(--size) * 0.09 + var(--grow));
        background: var(--ring);
        box-shadow:
            calc(var(--right) * 0.25) calc(var(--down) * 0.25) var(--ring),
            calc(var(--right) * 0.5) calc(var(--down) * 0.5) var(--ring),
            calc(var(--right) * 0.75) calc(var(--down) * 0.75) var(--ring),
            var(--right) var(--down) var(--ring);
    }

    .ringed::before {
        --grow: 4.5px;
        --ring: var(--rb-ink);
    }

    .ringed::after {
        --grow: 3px;
        --ring: #fff;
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

    .ringed b {
        right: calc(var(--size) * -0.05);
        bottom: calc(var(--size) * -0.13);
    }
</style>

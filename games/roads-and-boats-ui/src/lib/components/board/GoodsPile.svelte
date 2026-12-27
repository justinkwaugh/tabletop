<script lang="ts">
    import { THING, type Pile } from '$lib/map/arrangement.js'
    import { looseArt } from '$lib/images/art.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    let { pile }: { pile: Pile } = $props()

    const session = getGameSession()

    // A few things on a heap, the last one in front, each as upright as on the building it is from.
    const HEAPS: readonly (readonly (readonly [x: number, y: number])[])[] = [
        [[0, 0]],
        [
            [13, -9],
            [-9, 6]
        ],
        [
            [3, -15],
            [17, 3],
            [-12, 8]
        ]
    ]
    const heap = $derived(HEAPS[Math.min(pile.count, HEAPS.length) - 1])
    const more = $derived(session.yielded?.(pile.place, pile.good) ?? 0)
</script>

<g transform="translate({pile.at.x.toFixed(1)} {pile.at.y.toFixed(1)}) scale({pile.scale})">
    {#each heap as [x, y] (`${x} ${y}`)}
        <image
            href={looseArt(pile.good)}
            x={x - THING / 2}
            y={y - THING / 2}
            width={THING}
            height={THING}
        ></image>
    {/each}
    {#if pile.count > 1}
        <text class="number" x="48" y="48">{pile.count}</text>
    {/if}
    {#if more > 0}
        <g class="more" transform="translate(-34 -34)">
            <rect x="-26" y="-21" width="52" height="42" rx="6"></rect>
            <text y="12">+{more}</text>
        </g>
    {/if}
</g>

<style>
    .more rect {
        fill: #fbf5e7;
        stroke: #1d1713;
        stroke-width: 5;
    }

    .more text {
        font: 900 35px var(--rb-cut);
        text-anchor: middle;
        fill: #1d1713;
    }

    .number {
        font: 900 54px var(--rb-cut);
        text-anchor: end;
        fill: #fff;
        stroke: #1d1713;
        stroke-width: 13;
        stroke-linejoin: round;
        paint-order: stroke;
    }
</style>

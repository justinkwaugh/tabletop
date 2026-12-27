<script lang="ts">
    import type { Goods, PlaceId } from '@tabletop/roads-and-boats'
    import { goodArt } from '$lib/images/art.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    let {
        place,
        goods,
        x,
        y,
        scale = 1
    }: { place: PlaceId; goods: Goods; x: number; y: number; scale?: number } = $props()

    const session = getGameSession()

    const size = $derived((goods.length === 1 ? 80 : goods.length === 2 ? 64 : 57) * scale)
    const step = $derived(size / 2 + 2.5 * scale)
    const spots = $derived.by((): readonly (readonly [number, number])[] => {
        if (goods.length === 1) return [[0, 0]]
        if (goods.length === 2) {
            return [
                [-step, 0],
                [step, 0]
            ]
        }
        return [
            [-step, -step],
            [step, -step],
            [goods.length === 3 ? 0 : -step, step],
            [step, step]
        ]
    })
    const corner = $derived(5 * scale)
</script>

{#snippet tile(index: number, lift: number)}
    {@const [dx, dy] = spots[index]}
    <rect
        class="under"
        x={x + dx - size / 2}
        y={y + dy - size / 2 + lift * 5 * scale}
        width={size}
        height={size}
        rx={corner}
        stroke-width={2.5 * scale}
    ></rect>
{/snippet}

{#each goods as { good, count }, index (good)}
    {@const [dx, dy] = spots[index]}
    <rect
        class="shadow"
        x={x + dx - size / 2 + 5 * scale}
        y={y + dy - size / 2 + 6 * scale}
        width={size}
        height={size}
        rx={corner}
    ></rect>
    {#each { length: Math.min(count, 4) - 1 } as _, below (below)}
        {@render tile(index, Math.min(count, 4) - 1 - below)}
    {/each}
    <image
        href={goodArt(good)}
        x={x + dx - size / 2}
        y={y + dy - size / 2}
        width={size}
        height={size}
    ></image>
    <rect
        class="rim"
        x={x + dx - size / 2}
        y={y + dy - size / 2}
        width={size}
        height={size}
        rx={corner}
        stroke-width={3 * scale}
    ></rect>
{/each}
{#each goods as { good, count }, index (good)}
    {#if count > 1}
        {@const [dx, dy] = spots[index]}
        <text
            class="number"
            x={x + dx + size / 2 + 3 * scale}
            y={y + dy + size / 2 + 5 * scale}
            font-size={size * 0.7}
            stroke-width={12 * scale}>{count}</text
        >
    {/if}
    {@const more = session.yielded?.(place, good) ?? 0}
    {#if more > 0}
        {@const [dx, dy] = spots[index]}
        <g
            class="more"
            transform="translate({x + dx - size / 2} {y + dy - size / 2}) scale({size / 80})"
        >
            <rect x="-15" y="-21" width="52" height="42" rx="6"></rect>
            <text x="11" y="12">+{more}</text>
        </g>
    {/if}
{/each}

<style>
    .shadow {
        fill: #1d1713;
        fill-opacity: 0.5;
    }

    .under {
        fill: #e9dcc3;
        stroke: #1d1713;
    }

    .rim {
        fill: none;
        stroke: #1d1713;
    }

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
        font-family: var(--rb-cut);
        font-weight: 900;
        text-anchor: end;
        fill: #fff;
        stroke: #1d1713;
        stroke-linejoin: round;
        paint-order: stroke;
    }
</style>

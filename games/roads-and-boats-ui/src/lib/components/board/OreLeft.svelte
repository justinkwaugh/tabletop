<script lang="ts">
    import { Good, type Ore } from '@tabletop/roads-and-boats'

    let {
        ore,
        x,
        y,
        width,
        height
    }: { ore: Ore; x: number; y: number; width: number; height: number } = $props()

    const kinds = $derived.by(() => {
        const left = [
            { good: Good.Gold, count: ore.gold },
            { good: Good.Iron, count: ore.iron }
        ].filter(({ count }) => count > 0)
        return left.length > 0 ? left : [{ good: 'nothing', count: 0 }]
    })
    const share = $derived(width / kinds.length)
</script>

{#each kinds as { good, count }, index (good)}
    <g class={['ore', good]}>
        <rect x={x + index * share} {y} width={share} {height}></rect>
        <text x={x + (index + 0.5) * share} y={y + height * 0.87} font-size={height * 1.08}
            >{count}</text
        >
    </g>
{/each}

<style>
    rect {
        fill: #5b524a;
        stroke: #1d1713;
        stroke-width: 6;
    }

    text {
        font-family: var(--rb-cut);
        font-weight: 900;
        text-anchor: middle;
        fill: #e6dccb;
    }

    .gold rect {
        fill: #f2cd1f;
    }

    .gold text {
        fill: #1d1713;
    }

    .iron rect {
        fill: #c9402a;
    }

    .iron text {
        fill: #fff;
    }
</style>

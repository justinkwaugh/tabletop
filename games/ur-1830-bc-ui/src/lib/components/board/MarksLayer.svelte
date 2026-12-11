<script lang="ts">
    import type { HexId } from '@tabletop/ur-1830-bc'
    import { HexMark } from '$lib/model/session.svelte.js'
    import { HEX_RADIUS, hexCentre, hexPoints } from '$lib/utils/hexGeometry.js'
    import { Ink } from '$lib/utils/palette.js'

    // What the player may press on the map, the canal being laid out and the water sent to pumps:
    // the same on every look of the board.
    let {
        marks,
        path,
        pumpWater,
        onHex
    }: {
        marks: Map<HexId, HexMark>
        path: HexId[]
        pumpWater: Map<HexId, number>
        onHex?: (hexId: HexId) => void
    } = $props()

    const MARK_STYLE: Record<HexMark, { stroke: string; fill: string; dash?: string }> = {
        [HexMark.Buy]: { stroke: Ink.gold, fill: 'none', dash: '12 10' },
        [HexMark.Sell]: { stroke: Ink.carnelian, fill: 'none', dash: '12 10' },
        [HexMark.Picked]: { stroke: Ink.gold, fill: 'rgba(200,160,60,0.35)' },
        [HexMark.Path]: { stroke: Ink.lapis, fill: 'rgba(95,163,200,0.30)' },
        [HexMark.Next]: { stroke: Ink.shell, fill: 'none', dash: '6 9' },
        [HexMark.Site]: { stroke: Ink.gold, fill: 'none', dash: '12 10' },
        [HexMark.Irrigate]: { stroke: Ink.canal, fill: 'none', dash: '12 10' },
        [HexMark.Pump]: { stroke: Ink.lapis, fill: 'rgba(95,163,200,0.25)', dash: '12 10' },
        [HexMark.Remove]: { stroke: Ink.carnelian, fill: 'rgba(178,69,44,0.25)' }
    }

    const pathPoints = $derived(
        path
            .map(hexCentre)
            .map((point) => `${point.x},${point.y}`)
            .join(' ')
    )
</script>

<!-- A canal being laid out -->
{#if path.length > 1}
    <polyline
        points={pathPoints}
        fill="none"
        stroke={Ink.lapis}
        stroke-width="8"
        stroke-dasharray="2 12"
        stroke-linecap="round"
        pointer-events="none"
    ></polyline>
{/if}

<!-- What the player may press -->
<g class="press-marks">
    {#each [...marks] as [hexId, mark] (hexId)}
        {@const style = MARK_STYLE[mark]}
        <!-- A dark edge under the mark, so it reads on every terrain. -->
        <polygon
            points={hexPoints(hexId, HEX_RADIUS - 6)}
            fill="none"
            stroke={Ink.bitumen}
            stroke-width="7"
            stroke-dasharray={style.dash}
            stroke-opacity="0.55"
            pointer-events="none"
        ></polygon>
        <polygon
            points={hexPoints(hexId, HEX_RADIUS - 6)}
            fill={style.fill}
            stroke={style.stroke}
            stroke-width="4"
            stroke-dasharray={style.dash}
            class="target"
            data-mark={mark}
            role="button"
            tabindex="-1"
            aria-label={hexId}
            onclick={() => onHex?.(hexId)}
            onkeydown={(event) => event.key === 'Enter' && onHex?.(hexId)}
        ></polygon>
    {/each}
</g>
{#each [...pumpWater] as [hexId, amount] (hexId)}
    {@const centre = hexCentre(hexId)}
    <g pointer-events="none">
        <circle
            cx={centre.x + 24}
            cy={centre.y - 22}
            r="13"
            fill={Ink.canal}
            stroke={Ink.bitumen}
            stroke-width="2"
        ></circle>
        <text
            x={centre.x + 24}
            y={centre.y - 16}
            text-anchor="middle"
            class="figure"
            fill={Ink.bitumen}>{amount}</text
        >
    </g>
{/each}

<style>
    .target {
        cursor: pointer;
        pointer-events: all;
    }
    .target:hover {
        stroke-width: 8;
    }
    .figure {
        font-family: 'Ur Inter', sans-serif;
        font-weight: 800;
        font-size: 19px;
    }
</style>

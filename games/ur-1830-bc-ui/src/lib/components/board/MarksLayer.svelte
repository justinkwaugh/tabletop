<script lang="ts" module>
    import type { HexId } from '@tabletop/ur-1830-bc'
    import { HexMark } from '$lib/model/session.svelte.js'

    export type MarkArea = { hexId: HexId; points: string }

    const CHOICES = new Set([
        HexMark.Buy,
        HexMark.Sell,
        HexMark.SellMore,
        HexMark.RiskySite,
        HexMark.ForSale,
        HexMark.Next,
        HexMark.Site,
        HexMark.Irrigate,
        HexMark.Pump,
        HexMark.Watered,
        HexMark.Remove
    ])

    // While a choice is made, the areas without a mark dim. The map draws this wash under the
    // water, so the drops and the sea's figure stay bright over it.
    export function choiceWash(marks: Map<HexId, HexMark>, areas: MarkArea[]): string {
        if (![...marks.values()].some((mark) => CHOICES.has(mark))) return ''
        return areas
            .filter((area) => !marks.has(area.hexId))
            .map((area) => `M${area.points.replaceAll(' ', ' L')} Z`)
            .join(' ')
    }
</script>

<script lang="ts">
    import { HEX_RADIUS, areasOutline, hexCentre, hexPoints } from '$lib/utils/hexGeometry.js'
    import { Ink } from '$lib/utils/palette.js'
    import { areaName } from '$lib/utils/areas.js'

    let {
        marks,
        trace = [],
        path,
        pumpWater,
        onHex
    }: {
        marks: Map<HexId, HexMark>
        // Where the action history shows happened: outlined, never pressable.
        trace?: HexId[]
        path: HexId[]
        pumpWater: Map<HexId, number>
        onHex?: (hexId: HexId) => void
    } = $props()
    const uid = $props.id()
    const traceOutline = $derived(trace.length > 0 ? areasOutline(trace) : undefined)
    // Marked to show, not to press.
    const FIXED = new Set([HexMark.OwnLand])
    const WATERED = { stroke: Ink.river, fill: 'rgba(61, 110, 196, 0.32)' }

    const OUTLINE: Partial<Record<HexMark, { stroke: string; fill: string }>> = {
        [HexMark.Sell]: { stroke: Ink.carnelian, fill: 'none' },
        [HexMark.RiskySite]: { stroke: Ink.carnelian, fill: 'none' },
        [HexMark.SellMore]: { stroke: Ink.carnelian, fill: 'none' },
        [HexMark.ForSale]: { stroke: Ink.carnelian, fill: 'rgba(178, 69, 44, 0.42)' },
        [HexMark.Picked]: { stroke: Ink.gold, fill: 'rgba(200, 160, 60, 0.3)' },
        [HexMark.Path]: { stroke: Ink.lapis, fill: 'rgba(95, 163, 200, 0.3)' },
        [HexMark.Remove]: { stroke: Ink.carnelian, fill: 'rgba(178, 69, 44, 0.25)' },
        [HexMark.Watered]: WATERED,
        [HexMark.OwnLand]: WATERED
    }

    const INSET = HEX_RADIUS - 6
    // The plus on land a sale can add: a cross through the middle of the hex.
    const PLUS = 24
    const plusPath = (hexId: HexId) => {
        const { x, y } = hexCentre(hexId)
        return `M${x - PLUS},${y} H${x + PLUS} M${x},${y - PLUS} V${y + PLUS}`
    }

    const pathPoints = $derived(
        path
            .map(hexCentre)
            .map((point) => `${point.x},${point.y}`)
            .join(' ')
    )
</script>

<g class="press-marks">
    {#if path.length > 1}
        <polyline
            points={pathPoints}
            fill="none"
            stroke={Ink.lapis}
            stroke-width="7"
            stroke-opacity="0.8"
            stroke-linecap="round"
            stroke-linejoin="round"
            pointer-events="none"
        ></polyline>
    {/if}

    {#if traceOutline}
        <!-- One band round each group of touching areas, drawn inside its rim. -->
        <g class="trace" pointer-events="none">
            <clipPath id="{uid}-trace">
                <path d={traceOutline}></path>
            </clipPath>
            <path d={traceOutline} fill="rgba(251, 246, 236, 0.22)"></path>
            <g clip-path="url(#{uid}-trace)" fill="none" stroke-linejoin="round">
                <path d={traceOutline} stroke={Ink.bitumen} stroke-width="21"></path>
                <path d={traceOutline} stroke={Ink.shell} stroke-width="17"></path>
                <path d={traceOutline} stroke={Ink.bitumen} stroke-width="7"></path>
            </g>
        </g>
    {/if}

    {#each [...marks] as [hexId, mark] (hexId)}
        {@const outline = OUTLINE[mark]}
        {#if outline}
            <polygon
                points={hexPoints(hexId, INSET)}
                fill="none"
                stroke={Ink.bitumen}
                stroke-width="6"
                stroke-opacity="0.55"
                pointer-events="none"
            ></polygon>
            <polygon
                points={hexPoints(hexId, INSET)}
                fill={outline.fill}
                stroke={outline.stroke}
                stroke-width="3.5"
                pointer-events="none"
            ></polygon>
        {/if}
        {#if mark === HexMark.SellMore}
            <g pointer-events="none" data-plus>
                <path
                    d={plusPath(hexId)}
                    stroke={Ink.bitumen}
                    stroke-width="15"
                    stroke-linecap="round"
                ></path>
                <path d={plusPath(hexId)} stroke={Ink.shell} stroke-width="8" stroke-linecap="round"
                ></path>
            </g>
        {/if}
        {#if !FIXED.has(mark)}
            <polygon
                points={hexPoints(hexId)}
                fill="transparent"
                class="target"
                data-mark={mark}
                role="button"
                tabindex="-1"
                aria-label={areaName(hexId)}
                onclick={() => onHex?.(hexId)}
                onkeydown={(event) => event.key === 'Enter' && onHex?.(hexId)}
            ></polygon>
            <g class="hover-edge" pointer-events="none">
                <polygon
                    points={hexPoints(hexId, INSET)}
                    fill="none"
                    stroke={Ink.bitumen}
                    stroke-width="8"
                ></polygon>
                <polygon
                    points={hexPoints(hexId, INSET)}
                    fill="none"
                    stroke={Ink.shell}
                    stroke-width="4.5"
                ></polygon>
            </g>
        {/if}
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
    .hover-edge {
        visibility: hidden;
    }
    .target:hover + .hover-edge {
        visibility: visible;
    }
    .figure {
        font-family: 'Ur Inter', sans-serif;
        font-weight: 800;
        font-size: 19px;
    }
</style>

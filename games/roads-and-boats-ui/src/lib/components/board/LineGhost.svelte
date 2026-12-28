<script lang="ts">
    import { WorkKind, edgeSides, type Land } from '@tabletop/roads-and-boats'
    import { edgeMiddle, sideAngle } from '$lib/map/geometry.js'
    import { beside, bridgeSpan, lanePoints, wayPath } from '$lib/map/ways.js'
    import type { LineWork } from '$lib/model/constructionDesk.svelte.js'

    let { work, land }: { work: LineWork; land: Land } = $props()

    const way = $derived.by(() => {
        if (work.kind === WorkKind.Road) return wayPath(lanePoints(land, work.lane))
        if (work.kind === WorkKind.PowerLine) {
            return wayPath(beside(lanePoints(land, work.lane), 27))
        }
        return undefined
    })
    const bar = $derived.by(() => {
        if (work.kind === WorkKind.Bridge) {
            const { middle, angle, length } = bridgeSpan(land, work.site.id)
            return { middle, angle, length, depth: 50 }
        }
        if (work.kind === WorkKind.Wall || work.kind === WorkKind.Demolition) {
            const [{ side }] = edgeSides(work.edge)
            return {
                middle: edgeMiddle(work.edge),
                angle: sideAngle(side) + 90,
                length: 160,
                depth: 24
            }
        }
        return undefined
    })
</script>

{#if way}
    <path class="edge" d={way}></path>
    <path class="line" class:wire={work.kind === WorkKind.PowerLine} d={way}></path>
{:else if bar}
    <rect
        class="bar"
        class:gone={work.kind === WorkKind.Demolition}
        transform="translate({bar.middle.x.toFixed(1)} {bar.middle.y.toFixed(
            1
        )}) rotate({bar.angle})"
        x={-bar.length / 2}
        y={-bar.depth / 2}
        width={bar.length}
        height={bar.depth}
    ></rect>
{/if}

<style>
    path {
        fill: none;
    }

    .edge {
        stroke: #1d1713;
        stroke-width: 40;
    }

    .line {
        stroke: #fff;
        stroke-width: 25;
        stroke-dasharray: 30 20;
    }

    .wire {
        stroke: #ffd23f;
    }

    .bar {
        fill: #1d1713;
        stroke: #fff;
        stroke-width: 9;
        stroke-dasharray: 26 14;
        paint-order: stroke;
    }

    .gone {
        fill: var(--rb-warn);
    }
</style>

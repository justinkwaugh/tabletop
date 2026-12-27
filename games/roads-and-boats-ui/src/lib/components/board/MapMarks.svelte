<script lang="ts">
    import { SIDES, edgeId, type EdgeId } from '@tabletop/roads-and-boats'
    import { edgePath } from '$lib/map/geometry.js'
    import type { Mark } from '$lib/model/mapDesk.svelte.js'

    // The tiles something can be done on or with. Tiles that touch share one line between them.
    let { marks }: { marks: readonly Mark[] } = $props()

    const open = $derived(edgesOf(marks.filter(({ waits }) => !waits)))
    const waiting = $derived(
        edgesOf(marks.filter(({ waits }) => waits)).filter((edge) => !open.includes(edge))
    )

    function edgesOf(of: readonly Mark[]): EdgeId[] {
        return [...new Set(of.flatMap(({ tile }) => SIDES.map((side) => edgeId(tile, side))))]
    }

    function lines(edges: readonly EdgeId[]): string {
        return edges.map(edgePath).join('')
    }
</script>

<path class="edge" d={lines([...open, ...waiting])}></path>
<path class="waiting" d={lines(waiting)}></path>
<path class="open" d={lines(open)}></path>

<style>
    path {
        fill: none;
        stroke-linecap: round;
    }

    .edge {
        stroke: #1d1713;
        stroke-width: 22;
    }

    .open {
        stroke: #fff;
        stroke-width: 12;
    }

    .waiting {
        stroke: #a99d8c;
        stroke-width: 12;
        stroke-dasharray: 26 20;
    }
</style>

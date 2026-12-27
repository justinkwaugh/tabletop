<script lang="ts">
    import { add, hexCorners, loopPath, tileCenter } from '$lib/map/geometry.js'
    import type { Mark } from '$lib/model/mapDesk.svelte.js'

    // The tiles something can be done on or with.
    let { marks }: { marks: readonly Mark[] } = $props()

    const outline = $derived((of: readonly Mark[]) =>
        of
            .map(({ tile }) =>
                loopPath(hexCorners(6).map((corner) => add(tileCenter(tile), corner)))
            )
            .join('')
    )
</script>

<path class="edge" d={outline(marks)}></path>
<path class="open" d={outline(marks.filter(({ waits }) => !waits))}></path>
<path class="waiting" d={outline(marks.filter(({ waits }) => waits))}></path>

<style>
    path {
        fill: none;
        stroke-linejoin: round;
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

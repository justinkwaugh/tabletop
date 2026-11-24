<script lang="ts">
    import type { BoardLayout } from '$lib/utils/boardLayout.js'
    import { oneWayArrow, pointList } from '$lib/utils/mapGeometry.js'

    let { layout }: { layout: BoardLayout } = $props()

    // Symbols and nouns only, laid out from the centre of the bottom band.
    const ITEM_WIDTHS = [72, 62, 58, 64, 96]
    const TOTAL = ITEM_WIDTHS.reduce((sum, width) => sum + width, 0)

    const y = $derived(layout.keyY)
    const starts = $derived(
        ITEM_WIDTHS.map(
            (_, index) =>
                layout.width / 2 -
                TOTAL / 2 +
                ITEM_WIDTHS.slice(0, index).reduce((sum, width) => sum + width, 0)
        )
    )
    const arrow = $derived(
        pointList(oneWayArrow({ x: starts[3] - 2, y }, { x: starts[3] + 30, y }))
    )
</script>

<g class="key" aria-hidden="true">
    <rect x={starts[0]} y={y - 5} width="10" height="10" fill="var(--pr-start)"></rect>
    <text x={starts[0] + 15} {y} dy="3.7">start city</text>

    <circle cx={starts[1] + 5} cy={y} r="5.5" fill="var(--pr-panel)" stroke="var(--pr-ink)"
    ></circle>
    <text x={starts[1] + 15} {y} dy="3.7">income</text>

    <circle cx={starts[2] + 6} cy={y} r="7" fill="none" stroke="var(--pr-grown)" stroke-width="2"
    ></circle>
    <text x={starts[2] + 18} {y} dy="3.7">grown</text>

    <polygon points={arrow} fill="var(--pr-ink)"></polygon>
    <text x={starts[3] + 14} {y} dy="3.7">one way</text>

    <rect
        x={starts[4]}
        y={y - 6.5}
        width="16"
        height="13"
        rx="2"
        fill="var(--pr-panel)"
        stroke="var(--pr-ink)"
    ></rect>
    <text class="w" x={starts[4] + 8} {y} dy="3.2">W</text>
    <text x={starts[4] + 21} {y} dy="3.7">Western Build</text>
</g>

<style>
    .key text {
        fill: var(--pr-ink-soft);
        font-size: 10.5px;
    }

    .key .w {
        font-size: 9px;
        font-weight: 700;
        text-anchor: middle;
    }
</style>

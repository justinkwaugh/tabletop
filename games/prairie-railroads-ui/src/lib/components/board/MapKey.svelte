<script lang="ts">
    import type { BoardLayout } from '$lib/utils/boardLayout.js'
    import { pointList } from '$lib/utils/mapGeometry.js'

    let { layout }: { layout: BoardLayout } = $props()

    // Symbols and nouns only, on a pill of land centred under the land, in the bottom band.
    const ITEM_WIDTHS = [100, 70, 64, 78, 90, 130]
    const TOTAL = ITEM_WIDTHS.reduce((sum, width) => sum + width, 0) + 16
    const PILL_HEIGHT = 24

    const y = $derived(layout.keyY)
    const left = $derived(layout.landWidth / 2 - TOTAL / 2)
    // Each item's symbol is centred here, with its noun 16 units to the right.
    const at = $derived(
        ITEM_WIDTHS.map(
            (_, index) => left + 16 + ITEM_WIDTHS.slice(0, index).reduce((sum, w) => sum + w, 0)
        )
    )
    const arrow = $derived(
        pointList([
            { x: at[4] + 7, y },
            { x: at[4] - 6, y: y - 6 },
            { x: at[4] - 6, y: y + 6 }
        ])
    )
</script>

<g class="key" aria-hidden="true">
    <rect
        x={left}
        y={y - PILL_HEIGHT / 2}
        width={TOTAL}
        height={PILL_HEIGHT}
        rx={PILL_HEIGHT / 2}
        fill="var(--pr-key)"
        stroke="var(--pr-ground-border)"
    ></rect>

    <rect x={at[0] - 7} y={y - 7} width="14" height="14" fill="var(--pr-start)"></rect>
    <text x={at[0] + 16} {y} dy="4.5">start city</text>

    <circle cx={at[1]} cy={y} r="7" fill="var(--pr-spot)" stroke="var(--pr-ink)" stroke-width="1.4"
    ></circle>
    <text x={at[1] + 16} {y} dy="4.5">town</text>

    <circle
        cx={at[2]}
        cy={y}
        r="8"
        fill="var(--pr-city-rim)"
        stroke="var(--pr-ink)"
        stroke-width="1.2"
    ></circle>
    <circle cx={at[2]} cy={y} r="5" fill="var(--pr-spot)"></circle>
    <text x={at[2] + 16} {y} dy="4.5">city</text>

    <circle cx={at[3]} cy={y} r="8" fill="var(--pr-grown)" stroke="var(--pr-ink)" stroke-width="1.8"
    ></circle>
    <text x={at[3] + 16} {y} dy="4.5">grown</text>

    <polygon points={arrow} fill="var(--pr-ink)"></polygon>
    <text x={at[4] + 16} {y} dy="4.5">one way</text>

    <rect
        x={at[5] - 8}
        y={y - 7}
        width="16"
        height="14"
        rx="2"
        fill="var(--pr-card)"
        stroke="var(--pr-slate)"
        stroke-width="1.4"
    ></rect>
    <text class="w" x={at[5]} {y} dy="4">W</text>
    <text x={at[5] + 16} {y} dy="4.5">Western Build</text>
</g>

<style>
    .key text {
        fill: var(--pr-ink);
        font-family: 'Prairie Baskerville', Georgia, serif;
        font-size: 12px;
    }

    .key .w {
        font-family: 'Prairie Alegreya', Georgia, serif;
        font-size: 10px;
        font-weight: 700;
        text-anchor: middle;
    }
</style>

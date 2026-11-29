<script lang="ts">
    import { printedHex } from '@tabletop/wabash-cannonball'
    import { HEX_RADIUS, centredBaseline, hexCenter, hexPoints } from '$lib/utils/boardGeometry.js'

    // The empty corner of the board by Baltimore.
    const corner = hexCenter({ coords: printedHex(17, 7) })
    const left = corner.x - HEX_RADIUS
    const top = corner.y - 22
    const ROW = 17
    const SWATCH = 7

    const items = [
        { fill: 'var(--wc-farm)', letter: 'F', label: 'Farm' },
        { fill: 'var(--wc-timber)', letter: 'T', label: 'Timber' },
        { fill: 'var(--wc-mine)', letter: 'M', label: 'Mine' },
        { fill: 'var(--wc-city)', letter: '', label: 'City' },
        { fill: 'var(--wc-industrial)', letter: '', label: 'Industrial city' }
    ]

    const dotY = top + items.length * ROW
</script>

<g class="map-key">
    {#each items as item, index (item.label)}
        {@const y = top + index * ROW}
        <polygon
            points={hexPoints({ x: left, y }, SWATCH)}
            fill={item.fill}
            stroke="var(--wc-hex-line)"
        ></polygon>
        {#if item.letter}
            <text
                x={left}
                y={centredBaseline(y, 7)}
                font-size="7"
                font-weight="700"
                text-anchor="middle"
                fill="var(--wc-hex-letter)">{item.letter}</text
            >
        {/if}
        <text x={left + 12} y={centredBaseline(y, 9.5)} font-size="9.5" fill="var(--wc-ink-soft)"
            >{item.label}</text
        >
    {/each}
    <circle
        cx={left}
        cy={dotY}
        r="4.4"
        fill="var(--wc-development)"
        stroke="var(--wc-panel)"
        stroke-width="1.4"
    ></circle>
    <text x={left + 12} y={centredBaseline(dotY, 9.5)} font-size="9.5" fill="var(--wc-ink-soft)"
        >Development</text
    >
</g>

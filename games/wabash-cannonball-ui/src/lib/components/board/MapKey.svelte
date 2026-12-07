<script lang="ts">
    import { printedHex } from '@tabletop/wabash-cannonball'
    import { HEX_RADIUS, centredBaseline, hexCenter, hexPoints } from '$lib/utils/boardGeometry.js'
    import { COIN, VALUE_CUBE } from '$lib/utils/hexLayout.js'
    import { ValueMark } from '$lib/utils/mapLabels.js'
    import ValueCube from './ValueCube.svelte'

    // The key, in the empty corner of the board by Baltimore: the land as swatches, then each
    // mark drawn as it appears on a hex, every name in one column. Labels are in the table's own
    // face, as every other word off the map.
    const corner = hexCenter({ coords: printedHex(17, 7) })
    // As large as the corner allows: the card runs from the start cities' column to the board's
    // edge, so it grows down, not across.
    const CARD = { width: 102, padding: 6, rx: 6 }
    const LAND_ROW = 16
    const MARK_ROW = 18
    const DIVIDER_GAP = 9
    const SWATCH = 7
    const TEXT = 9.5
    // Clear of the start cities' column to its left, inside the board's edge to its right.
    const cardLeft = corner.x - HEX_RADIUS / 2 + 3.5
    const cardTop = corner.y - 36
    // The examples' column, and the names' column after it.
    const exampleX = cardLeft + CARD.padding + 17
    const labelX = cardLeft + CARD.padding + 36

    type Land = { label: string; fill: string; edge: string; width?: number }

    const land: Land[] = [
        { label: 'Farm', fill: 'var(--wc-cream)', edge: 'var(--wc-farm-edge)' },
        { label: 'Timber', fill: 'var(--wc-timber)', edge: 'var(--wc-farm-edge)' },
        { label: 'Mine', fill: 'var(--wc-mine)', edge: 'var(--wc-farm-edge)' },
        { label: 'City', fill: 'var(--wc-cream)', edge: 'var(--wc-city-outline)' },
        { label: 'Industrial', fill: 'var(--wc-industrial)', edge: 'var(--wc-industrial)' },
        { label: 'Chicago', fill: 'var(--wc-chicago)', edge: 'var(--wc-chicago-frame)', width: 1.2 }
    ]

    const landTop = cardTop + CARD.padding + LAND_ROW / 2
    const dividerY = landTop + (land.length - 0.5) * LAND_ROW + DIVIDER_GAP / 2
    const marksTop = dividerY + DIVIDER_GAP / 2 + MARK_ROW / 2
    const MARKS = ['Cost', 'Income', 'Developed', 'Timber pays'] as const
    const cardHeight = marksTop + (MARKS.length - 0.5) * MARK_ROW + CARD.padding - cardTop

    const markY = (index: number) => marksTop + index * MARK_ROW

    // A value cube of the key, centred on `x`, as a hex's value row draws it.
    function cube(
        mark: ValueMark.Current | ValueMark.Development | ValueMark.Developed,
        x: number,
        value?: number
    ) {
        const width = value === undefined ? 10.5 : 11.5
        const height = value === undefined ? 10.5 : VALUE_CUBE.height + 1.5
        return { mark, value, x: x - width / 2, y: -height / 2, width, height }
    }
</script>

<g class="map-key" text-rendering="geometricPrecision">
    <rect
        x={cardLeft}
        y={cardTop}
        width={CARD.width}
        height={cardHeight}
        rx={CARD.rx}
        fill="var(--wc-panel)"
        stroke="var(--wc-key-edge)"
        stroke-width="1.1"
    ></rect>

    {#each land as kind, index (kind.label)}
        {@const y = landTop + index * LAND_ROW}
        <polygon
            points={hexPoints({ x: exampleX, y }, SWATCH)}
            fill={kind.fill}
            stroke={kind.edge}
            stroke-width={kind.width ?? 0.9}
        ></polygon>
        <text
            x={labelX}
            y={centredBaseline(y, TEXT)}
            font-size={TEXT}
            font-family="var(--wc-font-ui)"
            fill="var(--wc-ink-soft)">{kind.label}</text
        >
    {/each}

    <line
        x1={cardLeft + CARD.padding}
        x2={cardLeft + CARD.width - CARD.padding}
        y1={dividerY}
        y2={dividerY}
        stroke="var(--wc-edge)"
        stroke-width="0.8"
    ></line>

    <!-- Cost: three pips, as a hex of cost three shows them. -->
    {#each [-1, 0, 1] as step (step)}
        <circle
            cx={exampleX + step * COIN.step * 1.2}
            cy={markY(0)}
            r={COIN.radius * 1.2}
            fill="var(--wc-pip)"
        ></circle>
    {/each}
    <!-- Income: the value now, and what development makes it. -->
    <ValueCube center={{ x: exampleX, y: markY(1) }} cube={cube(ValueMark.Current, -10.5, 1)} />
    <text
        x={exampleX}
        y={centredBaseline(markY(1), 9) - 0.6}
        font-size="9"
        font-weight="700"
        text-anchor="middle"
        fill="var(--wc-ink)">→</text
    >
    <ValueCube center={{ x: exampleX, y: markY(1) }} cube={cube(ValueMark.Development, 10.5, 3)} />
    <!-- Developed: the development cube with the value it gives. -->
    <ValueCube center={{ x: exampleX, y: markY(2) }} cube={cube(ValueMark.Developed, 0, 3)} />
    <!-- Timber: the empty development mark and what developing it pays. -->
    <ValueCube center={{ x: exampleX, y: markY(3) }} cube={cube(ValueMark.Development, -8)} />
    <text
        x={exampleX + 7}
        y={centredBaseline(markY(3), 10)}
        font-size="10"
        font-weight="700"
        text-anchor="middle"
        fill="var(--wc-timber-pay)">$2</text
    >

    {#each MARKS as label, index (label)}
        <text
            x={labelX}
            y={centredBaseline(markY(index), TEXT)}
            font-size={TEXT}
            font-family="var(--wc-font-ui)"
            fill="var(--wc-ink-soft)">{label}</text
        >
    {/each}
</g>

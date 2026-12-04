<script lang="ts">
    import { printedHex } from '@tabletop/wabash-cannonball'
    import {
        HEX_RADIUS,
        centredBaseline,
        hexCenter,
        hexCorners,
        hexPoints
    } from '$lib/utils/boardGeometry.js'
    import { COIN } from '$lib/utils/hexLayout.js'
    import { hatchPath } from '$lib/utils/mapGround.js'
    import { ValueMark } from '$lib/utils/mapLabels.js'
    import ValueCube from './ValueCube.svelte'

    // The empty corner of the board by Baltimore: the kinds as swatches, the marks as nouns.
    const corner = hexCenter({ coords: printedHex(17, 7) })
    const ROW = 15
    const SWATCH = 6.5
    const TEXT = 9
    // Clear of the start cities' column to its left.
    const cardLeft = corner.x - HEX_RADIUS / 2 + 3
    const left = cardLeft + SWATCH + 5
    const top = corner.y - 20
    const labelX = left + 12
    const MARK = 9

    type Kind = { label: string; fill: string; edge: string; rim?: string; hatch?: boolean }

    const kinds: Kind[] = [
        { label: 'Farm', fill: 'var(--wc-cream)', edge: 'var(--wc-farm-edge)' },
        { label: 'Timber', fill: 'var(--wc-timber)', edge: 'var(--wc-farm-edge)' },
        { label: 'Mine', fill: 'var(--wc-mine)', edge: 'var(--wc-farm-edge)' },
        {
            label: 'City',
            fill: 'var(--wc-city)',
            edge: 'var(--wc-farm-edge)',
            rim: 'var(--wc-city-rim)'
        },
        {
            label: 'Industrial city',
            fill: 'var(--wc-industrial)',
            edge: 'var(--wc-farm-edge)',
            hatch: true
        }
    ]

    const marks = ['Cost', 'Income', 'Development']
    const rows = kinds.length + marks.length
    const markTop = top + kinds.length * ROW
    const card = {
        x: cardLeft,
        y: top - ROW / 2 - 3,
        width: 92,
        height: rows * ROW + 6
    }

    const industrialRow = kinds.findIndex((kind) => kind.hatch)
    const swatchHatch = hatchPath(
        hexCorners({ x: left, y: top + industrialRow * ROW }, SWATCH - 0.5),
        3
    )

    // The key's swatches are blank: a white cube for Income, the dashed development mark.
    function blankCube(mark: ValueMark.Current | ValueMark.Development) {
        return { mark, x: -MARK / 2, y: -MARK / 2, width: MARK, height: MARK }
    }
</script>

<g class="map-key">
    <rect
        x={card.x}
        y={card.y}
        width={card.width}
        height={card.height}
        rx="6"
        fill="var(--wc-cream)"
        stroke="var(--wc-frame)"
        stroke-width="1.2"
    ></rect>
    {#each kinds as kind, index (kind.label)}
        {@const y = top + index * ROW}
        <polygon points={hexPoints({ x: left, y }, SWATCH)} fill={kind.fill} stroke={kind.edge}
        ></polygon>
        {#if kind.rim}
            <polygon
                points={hexPoints({ x: left, y }, SWATCH - 2)}
                fill="var(--wc-cream)"
                stroke={kind.rim}
                stroke-width="0.8"
            ></polygon>
        {/if}
        {#if kind.hatch}
            <path d={swatchHatch} fill="none" stroke="var(--wc-industrial-hatch)" stroke-width="1"
            ></path>
        {/if}
        <text x={labelX} y={centredBaseline(y, TEXT)} font-size={TEXT} fill="var(--wc-ink-soft)"
            >{kind.label}</text
        >
    {/each}
    <circle
        cx={left}
        cy={markTop}
        r={COIN.radius}
        fill="var(--wc-coin)"
        stroke="var(--wc-coin)"
        stroke-width={COIN.edge}
    ></circle>
    <ValueCube center={{ x: left, y: markTop + ROW }} cube={blankCube(ValueMark.Current)} />
    <ValueCube center={{ x: left, y: markTop + 2 * ROW }} cube={blankCube(ValueMark.Development)} />
    {#each marks as mark, index (mark)}
        <text
            x={labelX}
            y={centredBaseline(markTop + index * ROW, TEXT)}
            font-size={TEXT}
            fill="var(--wc-ink-soft)">{mark}</text
        >
    {/each}
</g>

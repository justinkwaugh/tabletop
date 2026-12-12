<script lang="ts" module>
    export const PRICE_WIDTH = 100
</script>

<script lang="ts">
    import { CentralShift, centredBaseline } from '$lib/utils/textBaseline.js'
    import {
        COLONIZATION_PRICE,
        INTERVENTION_BOX,
        LAND_TYPES,
        PRICE_TRACK,
        boxOf,
        type LandType,
        type UrGameState
    } from '@tabletop/ur-1830-bc'
    import { BOARD_TERRAIN } from '$lib/utils/boardArt.js'

    // The land price bar down the board's right edge, ochre above and red in the intervention
    // zone: the price, then the box a marker stands in. The four colonization spaces are the
    // colour of their land right across, number and all.
    let { prices, height }: { prices: UrGameState['prices']; height: number } = $props()

    const WIDTH = PRICE_WIDTH
    const INSET = 0
    const NUMBER_RIGHT = 44
    const BOX_X = 59
    const step = $derived((height - 2 * INSET) / PRICE_TRACK.length)
    const rowY = (box: number) => INSET + (PRICE_TRACK.length - 1 - box) * step
    // A small box on each row, and the land markers as cubes a little taller than a row standing
    // on theirs, so they read at the board's scale. Markers sharing a box overlap side by side,
    // centred on it and squeezed into the room between the price and the column's edge.
    const boxSize = $derived(step - 8)
    const markerSize = $derived(step + 2)
    const MARKER_ROOM = { left: NUMBER_RIGHT + 2, right: WIDTH - 2 }
    function markerXs(count: number): number[] {
        const centre = BOX_X + boxSize / 2
        const room = MARKER_ROOM.right - MARKER_ROOM.left - markerSize
        const spread = count > 1 ? Math.min(13, room / (count - 1)) : 0
        const start = Math.min(
            Math.max(centre - (markerSize + spread * (count - 1)) / 2, MARKER_ROOM.left),
            MARKER_ROOM.right - markerSize - spread * (count - 1)
        )
        return Array.from({ length: count }, (_, index) => start + index * spread)
    }

    const NAME: Record<LandType, string> = {
        hills: 'Hills',
        forest: 'Forest',
        savannah: 'Savannah',
        desert: 'Desert'
    }

    const OCHRE = '#efe0bf'
    const RED = '#c9483f'

    const colonization = new Map(
        LAND_TYPES.map((type) => [boxOf(COLONIZATION_PRICE[type]), type] as const)
    )

    const markersAt = $derived.by(() => {
        const at = new Map<number, (typeof LAND_TYPES)[number][]>()
        for (const type of LAND_TYPES) {
            const box = boxOf(prices[type])
            at.set(box, [...(at.get(box) ?? []), type])
        }
        return at
    })
</script>

<svg
    width={WIDTH}
    {height}
    viewBox="0 0 {WIDTH} {height}"
    class="block"
    role="img"
    aria-label="Land prices"
>
    <rect width={WIDTH} height={rowY(INTERVENTION_BOX)} fill={OCHRE}></rect>
    <rect
        y={rowY(INTERVENTION_BOX)}
        width={WIDTH}
        height={height - rowY(INTERVENTION_BOX)}
        fill={RED}
    ></rect>
    {#each PRICE_TRACK as price, box (box)}
        {@const y = rowY(box)}
        {@const low = box <= INTERVENTION_BOX}
        {@const land = colonization.get(box)}
        {#if land}
            <rect
                x="2"
                y={y + 1.5}
                width={WIDTH - 4}
                height={step - 3}
                fill={BOARD_TERRAIN[land].paper}
                stroke="#3a2410"
                stroke-opacity="0.55"
                stroke-width="1.2"
            ></rect>
        {/if}
        <text
            x={NUMBER_RIGHT}
            y={centredBaseline(y + step / 2, 21, CentralShift.garamond)}
            text-anchor="end"
            class="price"
            fill={low ? '#fbeee6' : '#2e1d0e'}
            stroke={land ? BOARD_TERRAIN[land].paper : 'none'}
            stroke-width="3"
            paint-order="stroke">{price}</text
        >
        <rect
            x={BOX_X}
            y={y + (step - boxSize) / 2}
            width={boxSize}
            height={boxSize}
            fill={low ? '#f7dfd6' : '#fbf6ea'}
            stroke={low ? '#7e2a22' : '#8a5a1e'}
            stroke-width="1.2"
        ></rect>
    {/each}
    <!-- The markers over every box, so a cube may stand over its neighbours' edges -->
    {#each [...markersAt] as [box, types] (box)}
        {#each types as type, index (type)}
            {@const size = markerSize}
            {@const x = markerXs(types.length)[index]}
            {@const my = Math.min(Math.max(rowY(box) + step / 2 - size / 2, 1), height - size - 1)}
            <!-- A wooden cube in the land's colour -->
            <rect
                {x}
                y={my}
                width={size}
                height={size}
                rx="3"
                fill={BOARD_TERRAIN[type].paper}
                stroke="#2b2420"
                stroke-width="2"
            >
                <title>{NAME[type]} price</title>
            </rect>
        {/each}
    {/each}
</svg>

<style>
    .price {
        font-family: 'Ur Garamond', serif;
        font-weight: 600;
        font-size: 21px;
        font-variant-numeric: oldstyle-nums proportional-nums;
    }
</style>

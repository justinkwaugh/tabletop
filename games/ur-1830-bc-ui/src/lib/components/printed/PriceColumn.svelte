<script lang="ts" module>
    export const PRICE_WIDTH = 84
</script>

<script lang="ts">
    import {
        COLONIZATION_BOX,
        INTERVENTION_BOX,
        LAND_TYPES,
        PRICE_TRACK,
        type UrGameState
    } from '@tabletop/ur-1830-bc'
    import { TERRAIN_ART, terrainFill, type Art } from '$lib/utils/boardArt.js'

    // The land price bar down the board's right edge, ochre above and red in the intervention
    // zone: the price, then the box a marker stands in. The four colonization spaces are the
    // colour of their land right across, number and all.
    let {
        prices,
        height,
        art = 'board'
    }: { prices: UrGameState['prices']; height: number; art?: Art } = $props()

    const WIDTH = PRICE_WIDTH
    const INSET = 0
    const NUMBER_RIGHT = 46
    const BOX_X = 52
    const step = $derived((height - 2 * INSET) / PRICE_TRACK.length)
    const rowY = (box: number) => INSET + (PRICE_TRACK.length - 1 - box) * step
    const boxSize = $derived(Math.min(step - 10, WIDTH - BOX_X - 8, 26))

    const OCHRE = { board: '#e2b05a', pencil: '#d39a3a' }
    const RED = { board: '#c9483f', pencil: '#c2462e' }

    const colonization = new Map(LAND_TYPES.map((type) => [COLONIZATION_BOX[type], type] as const))

    const markersAt = $derived.by(() => {
        const at = new Map<number, (typeof LAND_TYPES)[number][]>()
        for (const type of LAND_TYPES) at.set(prices[type], [...(at.get(prices[type]) ?? []), type])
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
    <rect width={WIDTH} height={rowY(INTERVENTION_BOX)} fill={OCHRE[art]}></rect>
    <rect
        y={rowY(INTERVENTION_BOX)}
        width={WIDTH}
        height={height - rowY(INTERVENTION_BOX)}
        fill={RED[art]}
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
                fill={terrainFill(art, land)}
                stroke="#3a2410"
                stroke-opacity="0.55"
                stroke-width="1.2"
            ></rect>
        {/if}
        <text
            x={NUMBER_RIGHT}
            y={y + step / 2}
            text-anchor="end"
            dominant-baseline="central"
            class="price"
            fill={low ? '#fbeee6' : '#2e1d0e'}
            stroke={land ? TERRAIN_ART[art][land].paper : 'none'}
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
        {#each markersAt.get(box) ?? [] as type, index (type)}
            {@const size = boxSize - 8}
            {@const x = BOX_X + 4 + index * 7}
            {@const my = y + (step - boxSize) / 2 + 4 - index * 3}
            {#if art === 'board'}
                <!-- A wooden cube in the land's colour -->
                <rect
                    {x}
                    y={my}
                    width={size}
                    height={size}
                    rx="2"
                    fill={TERRAIN_ART.board[type].paper}
                    stroke="#2b2420"
                    stroke-width="1.4"
                ></rect>
            {:else}
                <rect
                    {x}
                    y={my}
                    width={size}
                    height={size}
                    fill="#f2cf3e"
                    stroke="#6b5310"
                    stroke-width="1.6"
                ></rect>
                <rect
                    x={x + 4}
                    y={my + 4}
                    width={size - 8}
                    height={size - 8}
                    fill={terrainFill(art, type)}
                    stroke="#6b5310"
                    stroke-width="1"
                ></rect>
            {/if}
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

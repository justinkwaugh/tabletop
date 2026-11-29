<script lang="ts">
    import { assertExists } from '@tabletop/common'
    import {
        FORT_WAYNE,
        HexKind,
        MAP_HEXES,
        RailroadId,
        startCityRailroad,
        type MapHex
    } from '@tabletop/wabash-cannonball'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { HEX_RADIUS, centredBaseline, hexCenter, hexPoints } from '$lib/utils/boardGeometry.js'
    import { LABELS, WABASH_TAG } from '$lib/utils/cubeLayout.js'
    import { hexFigures } from '$lib/utils/mapLabels.js'
    import { RAILROAD_STYLE } from '$lib/utils/railroadStyle.js'

    const gameSession = getGameSession()

    const NAME_WIDTH = 54
    const START_BORDER = 2.2

    const FILLS: Record<HexKind, string> = {
        [HexKind.Farm]: 'var(--wc-farm)',
        [HexKind.Timber]: 'var(--wc-timber)',
        [HexKind.Mine]: 'var(--wc-mine)',
        [HexKind.City]: 'var(--wc-city)',
        [HexKind.IndustrialCity]: 'var(--wc-industrial)',
        [HexKind.Chicago]: 'var(--wc-chicago)',
        [HexKind.StartCity]: 'var(--wc-city)'
    }

    const LETTERS: Partial<Record<HexKind, string>> = {
        [HexKind.Farm]: 'F',
        [HexKind.Timber]: 'T',
        [HexKind.Mine]: 'M'
    }

    const START_FILLS: Partial<Record<RailroadId, string>> = {
        [RailroadId.PA]: 'var(--wc-start-pa)',
        [RailroadId.BO]: 'var(--wc-start-bo)',
        [RailroadId.NYC]: 'var(--wc-start-nyc)',
        [RailroadId.CO]: 'var(--wc-start-co)'
    }

    type Ground = { fill: string; stroke: string; width: number; radius: number }

    function ground(hex: MapHex): Ground {
        const railroadId = startCityRailroad(hex.id)
        if (!railroadId) {
            return {
                fill: FILLS[hex.kind],
                stroke: 'var(--wc-hex-line)',
                width: 1,
                radius: HEX_RADIUS
            }
        }
        const fill = START_FILLS[railroadId]
        assertExists(fill, `${railroadId} has no start city`)
        return {
            fill,
            stroke: RAILROAD_STYLE[railroadId].fill,
            width: START_BORDER,
            radius: HEX_RADIUS - START_BORDER / 2
        }
    }

    // Long names are compressed to stay inside their hex.
    function nameLength(name: string, size: number): number | undefined {
        return name.length * size * 0.56 > NAME_WIDTH ? NAME_WIDTH : undefined
    }

    const wabashOpen = $derived(gameSession.gameState.isOpen(RailroadId.Wabash))
</script>

<g class="map-layer">
    {#each MAP_HEXES as hex (hex.id)}
        {@const center = hexCenter(hex)}
        {@const look = ground(hex)}
        <polygon
            points={hexPoints(center, look.radius)}
            fill={look.fill}
            stroke={look.stroke}
            stroke-width={look.width}
        ></polygon>
    {/each}
    {#each MAP_HEXES as hex (hex.id)}
        {@const center = hexCenter(hex)}
        {@const figures = hexFigures(gameSession.gameState, hex)}
        {@const letter = LETTERS[hex.kind]}
        {#if letter && figures}
            <text
                x={center.x}
                y={centredBaseline(center.y + LABELS.plainCost.y, LABELS.plainCost.size)}
                font-size={LABELS.plainCost.size}
                font-weight="700"
                text-anchor="middle"
                fill="var(--wc-ink)">{figures.cost}</text
            >
            <text
                x={center.x}
                y={centredBaseline(center.y + LABELS.plainLetter.y, LABELS.plainLetter.size)}
                font-size={LABELS.plainLetter.size}
                font-weight="600"
                text-anchor="middle"
                fill="var(--wc-hex-letter)">{letter}</text
            >
        {:else if hex.name}
            {#if figures}
                <text
                    x={center.x}
                    y={centredBaseline(center.y + LABELS.cityFigures.y, LABELS.cityFigures.size)}
                    font-size={LABELS.cityFigures.size}
                    text-anchor="middle"
                    fill="var(--wc-hex-figure)"
                    >{figures.cost}{#each figures.incomes as income, index (index)}<tspan
                            dx="2"
                            fill="var(--wc-hex-divider)">|</tspan
                        ><tspan
                            dx="2"
                            font-weight={income.now ? 800 : 400}
                            fill={income.now ? 'var(--wc-ink)' : 'var(--wc-hex-figure)'}
                            >{income.value}</tspan
                        >{/each}</text
                >
            {/if}
            {@const label = figures ? LABELS.cityName : LABELS.startName}
            <text
                x={center.x}
                y={centredBaseline(center.y + label.y, label.size)}
                font-size={label.size}
                font-weight="700"
                text-anchor="middle"
                fill="var(--wc-ink)"
                textLength={nameLength(hex.name, label.size)}
                lengthAdjust="spacingAndGlyphs">{hex.name}</text
            >
            {#if hex.id === FORT_WAYNE && !wabashOpen}
                <rect
                    x={center.x + WABASH_TAG.x}
                    y={center.y + WABASH_TAG.y}
                    width={WABASH_TAG.width}
                    height={WABASH_TAG.height}
                    rx="2"
                    fill="var(--wc-railroad-wabash)"
                ></rect>
                <text
                    x={center.x + WABASH_TAG.x + WABASH_TAG.width / 2}
                    y={centredBaseline(center.y + WABASH_TAG.y + WABASH_TAG.height / 2, 6.5)}
                    font-size="6.5"
                    font-weight="800"
                    text-anchor="middle"
                    fill="var(--wc-on-railroad)">W</text
                >
            {/if}
        {/if}
    {/each}
</g>

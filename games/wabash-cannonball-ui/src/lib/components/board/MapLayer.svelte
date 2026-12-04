<script lang="ts">
    import { assertExists } from '@tabletop/common'
    import { figureWidth } from '$lib/fonts/figureMetrics.js'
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
    import {
        COIN,
        START_LABELS,
        coinCentres,
        hexLayout,
        squeezed,
        valueRowLayout
    } from '$lib/utils/hexLayout.js'
    import { dimPath, mapOutlinePath } from '$lib/utils/mapGround.js'
    import { coinCount, hexCubes, valueRow } from '$lib/utils/mapLabels.js'
    import { RAILROAD_STYLE } from '$lib/utils/railroadStyle.js'
    import ValueCube from './ValueCube.svelte'

    const gameSession = getGameSession()

    // A start city names its railroad on a plate: the short name in the railroad's text colour on
    // its own colour, as on its card's band, over the city's name.
    const PLATE = { y: -9.5, height: 12, padding: 4, rx: 2.5 }

    function plateOf(short: string) {
        const text = figureWidth(short, START_LABELS.short.size)
        const width = text + PLATE.padding * 2
        return { width, left: -width / 2 }
    }

    // Chicago, the map's goal, inverted like the industrial cities but a rank above them: deep
    // navy in a gold frame drawn over its edges, its name and pips in white.
    const CHICAGO = { fill: 'var(--wc-chicago)', frame: 'var(--wc-chicago-frame)', width: 2.4 }

    // Fort Wayne, where the Wabash starts, dressed as a start city: a rim in the Wabash's black
    // round a pale centre. The rim says whose home it is, so it carries no Wabash tag.
    const FORT_WAYNE_LOOK = {
        rim: 'var(--wc-railroad-wabash)',
        centre: 'var(--wc-start-wabash)',
        centreEdge: 'var(--wc-start-edge-wabash)'
    }

    // A city's cream centre (a railroad's tint on a start city) sits this far inside its rim.
    const RIM_INSET = 3.6

    type Paint = { fill: string; edge: string; width: number }
    type Ground = { outer: Paint; centre?: Paint }

    const EDGE = { farm: 0.9, hex: 1.4, start: 1.2, centre: 1.1 }

    const KIND_FILLS: Record<Exclude<HexKind, HexKind.StartCity>, string> = {
        [HexKind.Farm]: 'var(--wc-cream)',
        [HexKind.Timber]: 'var(--wc-timber)',
        [HexKind.Mine]: 'var(--wc-mine)',
        [HexKind.City]: 'var(--wc-cream)',
        [HexKind.IndustrialCity]: 'var(--wc-industrial)',
        [HexKind.Chicago]: 'var(--wc-chicago)'
    }

    // A plain city is cream with a simple dark outline, drawn over its neighbours' edges so none
    // of it is covered.
    const CITY_OUTLINE = { edge: 'var(--wc-city-outline)', width: 1.2 }

    const START_CENTRES: Partial<Record<RailroadId, Omit<Paint, 'width'>>> = {
        [RailroadId.PA]: { fill: 'var(--wc-start-pa)', edge: 'var(--wc-start-edge-pa)' },
        [RailroadId.BO]: { fill: 'var(--wc-start-bo)', edge: 'var(--wc-start-edge-bo)' },
        [RailroadId.NYC]: { fill: 'var(--wc-start-nyc)', edge: 'var(--wc-start-edge-nyc)' },
        [RailroadId.CO]: { fill: 'var(--wc-start-co)', edge: 'var(--wc-start-edge-co)' }
    }

    function ground(hex: MapHex): Ground {
        if (hex.kind === HexKind.StartCity) {
            const railroadId = startCityRailroad(hex.id)
            assertExists(railroadId, `${hex.id} is no railroad's start city`)
            const centre = START_CENTRES[railroadId]
            assertExists(centre, `${railroadId} has no start city`)
            return {
                outer: {
                    fill: RAILROAD_STYLE[railroadId].fill,
                    edge: 'var(--wc-hex-edge)',
                    width: EDGE.start
                },
                centre: { ...centre, width: EDGE.centre }
            }
        }
        if (hex.id === FORT_WAYNE) {
            return {
                outer: { fill: FORT_WAYNE_LOOK.rim, edge: 'var(--wc-hex-edge)', width: EDGE.start },
                centre: {
                    fill: FORT_WAYNE_LOOK.centre,
                    edge: FORT_WAYNE_LOOK.centreEdge,
                    width: EDGE.centre
                }
            }
        }
        if (hex.kind === HexKind.City) {
            return { outer: { fill: 'var(--wc-cream)', edge: 'none', width: 0 } }
        }
        if (hex.kind === HexKind.Chicago) {
            return { outer: { fill: CHICAGO.fill, edge: 'none', width: 0 } }
        }
        const farm = hex.kind === HexKind.Farm
        return {
            outer: {
                fill: KIND_FILLS[hex.kind],
                edge: farm ? 'var(--wc-farm-edge)' : 'var(--wc-hex-edge)',
                width: farm ? EDGE.farm : EDGE.hex
            }
        }
    }

    // The railroad's short name over a start city's name.
    function shortName(hex: MapHex): string | undefined {
        const railroadId = startCityRailroad(hex.id)
        return railroadId ? RAILROAD_STYLE[railroadId].short : undefined
    }

    const GROUNDS = MAP_HEXES.map((hex) => ({ hex, center: hexCenter(hex), look: ground(hex) }))
    const CHICAGO_CENTRES = MAP_HEXES.filter((hex) => hex.kind === HexKind.Chicago).map(hexCenter)
    // The playing area's edge, ruled round its outer hexes.
    const OUTLINE = mapOutlinePath()

    const CITY_CENTRES = MAP_HEXES.filter(
        (hex) => hex.kind === HexKind.City && hex.id !== FORT_WAYNE
    ).map(hexCenter)

    // Every hex top to bottom: coins, value row (the railroad cubes are the track layer's).
    const marks = $derived(
        MAP_HEXES.map((hex) => {
            const layout = hexLayout(hex, hexCubes(gameSession.gameState, hex).length)
            const row = valueRow(gameSession.gameState, hex)
            return {
                hex,
                center: hexCenter(hex),
                coins: coinCentres(coinCount(hex)),
                name: layout.name,
                slotName: layout.slotName,
                short: shortName(hex),
                railroad: startCityRailroad(hex.id),
                values: valueRowLayout(row, layout.valueY),
                // An industrial city and Chicago are inverted: dark, their name and pips light.
                inverted: hex.kind === HexKind.IndustrialCity || hex.kind === HexKind.Chicago
            }
        })
    )

    // While the map offers picks, one flat translucent layer over every land hex that is not a
    // pick, above the ground and beneath every hex's coins, value row and railroad cubes, so the
    // picks keep their own colours. Its fill carries the alpha: no opacity or filter.
    const dim = $derived(gameSession.picks.length > 0 ? dimPath(gameSession.picks) : undefined)
</script>

<!-- Every name and figure on the map in the figures face. -->
<g class="map-layer" font-family="var(--wc-font-figures)">
    <!-- The playing area's edge, drawn first and twice its width: every hex covers its inner half,
         so the same outer rule shows round every hex, start cities and Chicago alike. -->
    <path
        class="map-outline"
        d={OUTLINE}
        fill="none"
        stroke="var(--wc-map-outline)"
        stroke-width="3.6"
        stroke-linecap="round"
        aria-hidden="true"
    ></path>
    {#each GROUNDS as { hex, center, look } (hex.id)}
        <polygon
            points={hexPoints(center)}
            fill={look.outer.fill}
            stroke={look.outer.edge}
            stroke-width={look.outer.width}
            role={hex.name ? 'img' : undefined}
            aria-label={hex.name}
            data-hex={hex.id}
        ></polygon>
        {#if look.centre}
            <polygon
                points={hexPoints(center, HEX_RADIUS - RIM_INSET)}
                fill={look.centre.fill}
                stroke={look.centre.edge}
                stroke-width={look.centre.width}
            ></polygon>
        {/if}
    {/each}
    {#each CITY_CENTRES as center (`${center.x},${center.y}`)}
        <polygon
            class="city-outline"
            points={hexPoints(center, HEX_RADIUS - CITY_OUTLINE.width / 2)}
            fill="none"
            stroke={CITY_OUTLINE.edge}
            stroke-width={CITY_OUTLINE.width}
        ></polygon>
    {/each}
    {#each CHICAGO_CENTRES as center (`${center.x},${center.y}`)}
        <polygon
            class="chicago-frame"
            points={hexPoints(center, HEX_RADIUS - CHICAGO.width / 2)}
            fill="none"
            stroke={CHICAGO.frame}
            stroke-width={CHICAGO.width}
        ></polygon>
    {/each}
    {#if dim}
        <path class="dim" d={dim} fill="var(--wc-dim)" aria-hidden="true"></path>
    {/if}
    {#each marks as mark (mark.hex.id)}
        {@const center = mark.center}
        {#each mark.coins as x, index (index)}
            <circle
                cx={center.x + x}
                cy={center.y + COIN.y}
                r={COIN.radius}
                fill={mark.inverted ? 'var(--wc-pip-on-industrial)' : 'var(--wc-pip)'}
            ></circle>
        {/each}
        {#if mark.short && mark.railroad}
            {@const plate = plateOf(mark.short)}
            {@const style = RAILROAD_STYLE[mark.railroad]}
            <rect
                x={center.x + plate.left}
                y={center.y + PLATE.y - PLATE.height / 2}
                width={plate.width}
                height={PLATE.height}
                rx={PLATE.rx}
                fill={style.fill}
            ></rect>
            <text
                x={center.x}
                y={centredBaseline(center.y + PLATE.y, START_LABELS.short.size)}
                font-size={START_LABELS.short.size}
                font-weight="700"
                text-anchor="middle"
                fill={style.text}>{mark.short}</text
            >
        {/if}
        {#if mark.name && mark.hex.name}
            <text
                x={center.x}
                y={center.y + mark.name.y}
                font-size={mark.name.size}
                font-weight="700"
                text-anchor="middle"
                fill={mark.inverted ? 'var(--wc-on-industrial)' : 'var(--wc-ink)'}
                textLength={squeezed(mark.hex.name, mark.name)}
                lengthAdjust="spacingAndGlyphs">{mark.hex.name}</text
            >
        {/if}
        {#if mark.slotName && mark.hex.name}
            <text
                class="slot-name"
                x={center.x}
                y={center.y + mark.slotName.y}
                font-size={mark.slotName.size}
                font-weight="700"
                text-anchor="middle"
                fill="var(--wc-ink)"
                textLength={squeezed(mark.hex.name, mark.slotName)}
                lengthAdjust="spacingAndGlyphs">{mark.hex.name}</text
            >
        {/if}
        {#each mark.values.cubes as cube, index (index)}
            <ValueCube {center} {cube} />
        {/each}
        {#each mark.values.texts as line, index (index)}
            <text
                x={center.x + line.x}
                y={center.y + line.y}
                font-size={line.size}
                font-weight="700"
                text-anchor="middle"
                fill={line.payment ? 'var(--wc-timber-pay)' : 'var(--wc-ink)'}>{line.text}</text
            >
        {/each}
    {/each}
</g>

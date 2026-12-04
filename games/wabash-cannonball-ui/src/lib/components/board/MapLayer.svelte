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
    import {
        COIN,
        START_LABELS,
        WABASH_TAG,
        coinCentres,
        hexLayout,
        squeezed,
        valueRowLayout
    } from '$lib/utils/hexLayout.js'
    import { INDUSTRIAL_HATCH, dimPath, industrialHatchPath } from '$lib/utils/mapGround.js'
    import { coinCount, hexCubes, valueRow } from '$lib/utils/mapLabels.js'
    import { RAILROAD_STYLE } from '$lib/utils/railroadStyle.js'
    import ValueCube from './ValueCube.svelte'

    const gameSession = getGameSession()

    // A city's cream centre (a railroad's tint on a start city) sits this far inside its rim.
    const RIM_INSET = 3.6

    type Paint = { fill: string; edge: string; width: number }
    type Ground = { outer: Paint; centre?: Paint }

    const EDGE = { farm: 0.9, hex: 1.4, start: 1.2, centre: 1.1 }

    const KIND_FILLS: Record<Exclude<HexKind, HexKind.StartCity>, string> = {
        [HexKind.Farm]: 'var(--wc-cream)',
        [HexKind.Timber]: 'var(--wc-timber)',
        [HexKind.Mine]: 'var(--wc-mine)',
        [HexKind.City]: 'var(--wc-city)',
        [HexKind.IndustrialCity]: 'var(--wc-industrial)',
        [HexKind.Chicago]: 'var(--wc-chicago)'
    }

    const RIMS: Partial<Record<HexKind, string>> = {
        [HexKind.City]: 'var(--wc-city-rim)',
        [HexKind.Chicago]: 'var(--wc-chicago-rim)'
    }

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
        const farm = hex.kind === HexKind.Farm
        const outer = {
            fill: KIND_FILLS[hex.kind],
            edge: farm ? 'var(--wc-farm-edge)' : 'var(--wc-hex-edge)',
            width: farm ? EDGE.farm : EDGE.hex
        }
        const rim = RIMS[hex.kind]
        return rim
            ? { outer, centre: { fill: 'var(--wc-cream)', edge: rim, width: EDGE.centre } }
            : { outer }
    }

    // The railroad's short name over a start city's name.
    function shortName(hex: MapHex): string | undefined {
        const railroadId = startCityRailroad(hex.id)
        return railroadId ? RAILROAD_STYLE[railroadId].short : undefined
    }

    const GROUNDS = MAP_HEXES.map((hex) => ({ hex, center: hexCenter(hex), look: ground(hex) }))
    const HATCH = industrialHatchPath()

    const wabashOpen = $derived(gameSession.gameState.isOpen(RailroadId.Wabash))

    // Every hex top to bottom: coins, value row (the railroad cubes are the track layer's).
    const marks = $derived(
        MAP_HEXES.map((hex) => {
            const wabashTag = hex.id === FORT_WAYNE && !wabashOpen
            const layout = hexLayout(hex, hexCubes(gameSession.gameState, hex).length, wabashTag)
            const row = valueRow(gameSession.gameState, hex)
            return {
                hex,
                center: hexCenter(hex),
                coins: coinCentres(coinCount(hex)),
                name: layout.name,
                slotName: layout.slotName,
                short: shortName(hex),
                values: valueRowLayout(row, layout.valueY, layout.valueX),
                wabashTag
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
    <path
        d={HATCH}
        fill="none"
        stroke="var(--wc-industrial-hatch)"
        stroke-width={INDUSTRIAL_HATCH.width}
    ></path>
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
                fill="var(--wc-coin)"
                stroke="var(--wc-coin)"
                stroke-width={COIN.edge}
            ></circle>
        {/each}
        {#if mark.short}
            <text
                x={center.x}
                y={center.y + START_LABELS.short.y}
                font-size={START_LABELS.short.size}
                font-weight="700"
                text-anchor="middle"
                fill="var(--wc-ink)"
                textLength={squeezed(mark.short, START_LABELS.short)}
                lengthAdjust="spacingAndGlyphs">{mark.short}</text
            >
        {/if}
        {#if mark.name && mark.hex.name}
            <text
                x={center.x}
                y={center.y + mark.name.y}
                font-size={mark.name.size}
                font-weight="700"
                text-anchor="middle"
                fill="var(--wc-ink)"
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
        {#if mark.wabashTag}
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
                y={centredBaseline(
                    center.y + WABASH_TAG.y + WABASH_TAG.height / 2,
                    WABASH_TAG.size
                )}
                font-size={WABASH_TAG.size}
                font-weight="700"
                text-anchor="middle"
                fill="var(--wc-on-railroad)">W</text
            >
        {/if}
    {/each}
</g>

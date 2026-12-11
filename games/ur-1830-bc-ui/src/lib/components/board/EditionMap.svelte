<script lang="ts">
    import type { Color } from '@tabletop/common'
    import {
        KINGDOM_IDS,
        KingdomId,
        NATIONS,
        NationStatus,
        PRINTED_CANALS,
        canalId,
        hex,
        homeland,
        type HexId,
        type NationId,
        type UrGameState
    } from '@tabletop/ur-1830-bc'
    import type { HexMark } from '$lib/model/session.svelte.js'
    import { BOARD_TERRAIN, ART_TILE } from '$lib/utils/boardArt.js'
    import {
        MAP_FRAME,
        cellPoints,
        cellSides,
        hexCentre,
        hexEdges,
        mapCells,
        pointAlong,
        riverStrokes,
        type MapCell,
        type Point
    } from '$lib/utils/hexGeometry.js'
    import { KingdomColor } from '$lib/utils/palette.js'
    import { lettersAlong, stateLetters } from '$lib/utils/stateNames.js'
    import MapTokens from './MapTokens.svelte'
    import MarksLayer from './MarksLayer.svelte'

    // The land between the rivers as the second edition's board draws it: a rectangle of flat
    // land colours with their small drawings, a dark river ribbon with its flow marked, the states
    // ruled off and edged in their colours and named along their land.
    let {
        gameState,
        colorOf,
        marks = new Map(),
        path = [],
        pumpWater = new Map(),
        onHex
    }: {
        gameState: UrGameState
        colorOf: (playerId: string) => Color | undefined
        marks?: Map<HexId, HexMark>
        path?: HexId[]
        pumpWater?: Map<HexId, number>
        onHex?: (hexId: HexId) => void
    } = $props()

    const WIDTH = MAP_FRAME.right - MAP_FRAME.left
    const HEIGHT = MAP_FRAME.bottom - MAP_FRAME.top

    // The board rules Akkad off in white.
    const STATE_COLOR: Record<KingdomId, string> = { ...KingdomColor, [KingdomId.Akkad]: '#f4f1ea' }
    const RIVER = '#33478f'
    const RIVER_LINE = '#a9b9e3'
    const RIVER_WIDTH = 23
    const FISH_INK = '#bcc8e8'
    // A slim fish swimming right: pointed nose, a small fin on the back and one below, a forked
    // tail.
    const FISH =
        'M15,0 C12,-2.6 5,-3.9 -2,-3.7 L-9,-2.2 L-14,-5 L-12.2,0 L-14,5 L-9,2.2 C-3,3.6 7,3.4 15,0 Z ' +
        'M3,-3.8 L-1,-6.6 L-4,-3.6 Z M-2,3.4 L-5,5.6 L-6,3 Z'
    const DARK = '#2b2420'
    // A pale edge behind the nation names, so they read on dark forest and over canals.
    const NAME_EDGE = 'rgba(247, 244, 238, 0.72)'

    const cells = mapCells()
    const kingdomOf = (cell: MapCell) => hex(cell.hexId ?? cell.nearest).kingdom
    const terrainOf = (cell: MapCell) => hex(cell.hexId ?? cell.nearest).terrain

    function toward(point: Point, target: Point, distance: number): Point {
        const dx = target.x - point.x
        const dy = target.y - point.y
        const length = Math.hypot(dx, dy)
        return { x: point.x + (dx / length) * distance, y: point.y + (dy / length) * distance }
    }

    // State borders: each state rules round its own land, the line drawn twice as wide as it
    // shows and clipped to the state, so only the half inside shows. Where two states meet their
    // two colours lie side by side on the hex side; along the frame the same width shows.
    const BORDER = 3.5
    const sides = cellSides(cells)
    const states = KINGDOM_IDS.map((kingdomId) => {
        const own = cells.filter((cell) => kingdomOf(cell) === kingdomId)
        const land = own
            .map((cell) => `M${cellPoints(cell.centre).replaceAll(' ', ' L')} Z`)
            .join(' ')
        const rim = sides
            .filter(
                (side) => (kingdomOf(side.a) === kingdomId) !== (kingdomOf(side.b) === kingdomId)
            )
            .map(
                (side) =>
                    `M${side.from.x.toFixed(1)},${side.from.y.toFixed(1)} L${side.to.x.toFixed(1)},${side.to.y.toFixed(1)}`
            )
            .join(' ')
        return { kingdomId, land, rim, color: STATE_COLOR[kingdomId] }
    })

    const rivers = riverStrokes()
    // Where the board puts its fish, in stretches down each river: just in from the sources of
    // the first and second rivers and again further down, once on the third, twice on the lower
    // river and once by the mouth.
    const FISH_PLACES: Record<string, number[]> = {
        one: [1.5, 5.5],
        two: [1.5, 3.5],
        three: [1.6],
        lower: [0.6, 3.5],
        mouth: [0.5]
    }
    const fish = rivers.flatMap((river) =>
        (FISH_PLACES[river.id] ?? []).map((stretch) => pointAlong(river, stretch))
    )
    // Each river's number, in an upright drop on the river just inside the board: the order the
    // rivers flow in the rainy season.
    const RIVER_NUMBER = { one: 1, two: 2, three: 3 } as const
    // River 2 comes in from the top: its drop sits further down, clear of the frame.
    const SOURCE_STRETCH = { one: 0.62, two: 1.0, three: 0.62 } as const
    const DROP = 'M0,-21 C3,-14 13,-7 13,3 A13,13 0 1 1 -13,3 C-13,-7 -3,-14 0,-21 Z'
    const DROP_FILL = '#d6e2f6'
    const sources = rivers
        .filter((river) => river.id in RIVER_NUMBER)
        .map((river) => ({
            riverId: river.id as keyof typeof RIVER_NUMBER,
            ...pointAlong(river, SOURCE_STRETCH[river.id as keyof typeof RIVER_NUMBER])
        }))

    // Babylon's name runs up its western land as on the board, west of Barahshum and east of
    // Calah, on to the river.
    const NAME_PATH: Partial<Record<KingdomId, Point[]>> = {
        [KingdomId.Babylon]: [
            { x: 125, y: 820 },
            { x: 165, y: 735 },
            { x: 230, y: 600 },
            { x: 300, y: 540 },
            { x: 372, y: 500 },
            { x: 408, y: 415 }
        ]
    }
    const stateNames = KINGDOM_IDS.map((kingdomId) => {
        const path = NAME_PATH[kingdomId]
        return {
            kingdomId,
            letters: path ? lettersAlong(kingdomId, path) : stateLetters(kingdomId, 0.85)
        }
    })

    function letterInk(kingdomId: KingdomId) {
        switch (kingdomId) {
            case KingdomId.Akkad:
                return { fill: '#f7f4ee', stroke: DARK }
            case KingdomId.Persia:
                return { fill: '#f7f4ee', stroke: '#141110' }
            case KingdomId.Sumer:
                return { fill: KingdomColor[kingdomId], stroke: '#4a3a0a' }
            default:
                return { fill: KingdomColor[kingdomId], stroke: '#f7f4ee' }
        }
    }

    const nations = $derived(
        gameState.nations
            .filter((nation) => nation.status !== NationStatus.Dissolved)
            .map((nation) => ({ id: nation.id, hexIds: new Set<HexId>(homeland(nation.id)) }))
    )

    // A nation's homeland ruled round in dots, just inside its rim.
    const edges = hexEdges()
    function nationRim(hexIds: Set<HexId>) {
        return edges.flatMap((edge) => {
            const inside = [edge.hexId, edge.neighbourId].filter(
                (hexId): hexId is HexId => hexId !== undefined && hexIds.has(hexId)
            )
            const outside =
                edge.neighbourId === undefined ||
                !(hexIds.has(edge.hexId) && hexIds.has(edge.neighbourId))
            if (inside.length !== 1 || !outside) return []
            const centre = hexCentre(inside[0])
            return [{ a: toward(edge.from, centre, 6), b: toward(edge.to, centre, 6) }]
        })
    }

    // The First Akkadians' land, whose name runs across its middle and whose markers are there
    // from the start: the markers sit a little lower to clear it.
    const lowered = $derived(
        new Set<string>(
            nations.flatMap((nation) => {
                const label = nationLabel(nation.id)
                return label.onCanal || nation.hexIds.size === 1 ? [] : [...nation.hexIds]
            })
        )
    )

    // Names the board sets on two lines in the middle of their area.
    const STACKED: Partial<Record<NationId, string[]>> = { barahshum: ['BARAH', 'SHUM'] }

    // A nation whose homeland is joined by the board's own canal is named along that canal,
    // resting on it; any other is named across the middle of its land, Barahshum on two lines.
    function nationLabel(nationId: NationId) {
        const land = homeland(nationId)
        const centres = land.map(hexCentre)
        const name = NATIONS[nationId].name.toUpperCase()
        const onCanal =
            land.length > 1 &&
            land
                .slice(1)
                .every((hexId, index) => PRINTED_CANALS.includes(canalId(land[index], hexId)))
        if (onCanal) {
            const first = centres[0]
            const last = centres[centres.length - 1]
            let angle = (Math.atan2(last.y - first.y, last.x - first.x) * 180) / Math.PI
            if (angle > 90) angle -= 180
            if (angle <= -90) angle += 180
            return {
                x: (first.x + last.x) / 2,
                y: (first.y + last.y) / 2,
                angle,
                onCanal,
                lines: [name]
            }
        }
        const x = centres.reduce((sum, point) => sum + point.x, 0) / centres.length
        const y = centres.reduce((sum, point) => sum + point.y, 0) / centres.length
        const stacked = STACKED[nationId]
        if (stacked) return { x, y: y - 3, angle: 0, onCanal, lines: stacked }
        return { x, y: y + (land.length > 1 ? 4 : 8), angle: 0, onCanal, lines: [name] }
    }
</script>

<svg
    viewBox="{MAP_FRAME.left} {MAP_FRAME.top} {WIDTH} {HEIGHT}"
    width={WIDTH}
    height={HEIGHT}
    class="block"
    role="img"
    aria-label="The land between the rivers"
>
    <defs>
        {#each Object.entries(BOARD_TERRAIN) as [terrain, texture] (terrain)}
            <pattern
                id="ur-board-{terrain}"
                patternUnits="userSpaceOnUse"
                width={ART_TILE}
                height={ART_TILE}
            >
                <rect width={ART_TILE} height={ART_TILE} fill={texture.paper}></rect>
                {#each texture.marks as mark, index (index)}
                    <path
                        d={mark.d}
                        fill={mark.fill ?? 'none'}
                        stroke={mark.stroke ?? 'none'}
                        stroke-width={mark.width ?? 1}
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        opacity={mark.opacity ?? 1}
                    ></path>
                {/each}
            </pattern>
        {/each}
        <!-- A city: a pale square on a little stand -->
        <symbol id="ur-city-board" viewBox="-30 -30 60 60">
            <path d="M-4,22 v6 M4,22 v6 M-9,28 h18" stroke="#5b5550" stroke-width="2" fill="none"
            ></path>
            <rect
                x="-24"
                y="-24"
                width="48"
                height="46"
                fill="#f7f4ec"
                stroke="#5b5550"
                stroke-width="2"
            ></rect>
            <rect
                x="-18"
                y="-18"
                width="36"
                height="34"
                fill="none"
                stroke="#b9b2a6"
                stroke-width="1.4"
            ></rect>
        </symbol>
        {#each states as state (state.kingdomId)}
            <clipPath id="ur-state-{state.kingdomId}">
                <path d={state.land}></path>
            </clipPath>
        {/each}
        <clipPath id="ur-board-frame">
            <rect x={MAP_FRAME.left} y={MAP_FRAME.top} width={WIDTH} height={HEIGHT}></rect>
        </clipPath>
    </defs>

    <g clip-path="url(#ur-board-frame)">
        <!-- The land, out to the frame -->
        {#each cells as cell, index (index)}
            <polygon
                id={cell.hexId ? `ur-hex-${cell.hexId}` : undefined}
                points={cellPoints(cell.centre)}
                fill="url(#ur-board-{terrainOf(cell)})"
                stroke={DARK}
                stroke-opacity="0.35"
                stroke-width="1.2"
            ></polygon>
        {/each}

        <!-- The rivers: one even ribbon, navy with a pale line just inside its edge, each layer laid
             for all rivers at once so they run together where they meet; pale fish swim down
             the flow. -->
        <g fill="none" stroke-linecap="round" stroke-linejoin="round">
            {#each [{ ink: RIVER, width: RIVER_WIDTH }, { ink: RIVER_LINE, width: RIVER_WIDTH - 3.6 }, { ink: RIVER, width: RIVER_WIDTH - 6.2 }] as layer, index (index)}
                {#each rivers as river (river.id)}
                    <path d={river.d} stroke={layer.ink} stroke-width={layer.width}></path>
                {/each}
            {/each}
        </g>
        {#each fish as one, index (index)}
            <path
                d={FISH}
                fill={FISH_INK}
                transform="translate({one.x} {one.y}) rotate({one.angle}) scale(1 {Math.abs(
                    one.angle
                ) > 90
                    ? -1
                    : 1})"
            ></path>
        {/each}

        <!-- Independent nations: a dotted rim and the name -->
        {#each nations as nation (nation.id)}
            <g stroke={DARK} stroke-width="3.5" stroke-linecap="round" stroke-dasharray="0 8">
                {#each nationRim(nation.hexIds) as line, index (index)}
                    <line x1={line.a.x} y1={line.a.y} x2={line.b.x} y2={line.b.y}></line>
                {/each}
            </g>
        {/each}

        <!-- State borders, and the frame where each state meets it -->
        {#each states as state (state.kingdomId)}
            <g clip-path="url(#ur-state-{state.kingdomId})">
                <path
                    d={state.rim}
                    fill="none"
                    stroke={state.color}
                    stroke-width={BORDER * 2}
                    stroke-linecap="round"
                ></path>
                <rect
                    x={MAP_FRAME.left}
                    y={MAP_FRAME.top}
                    width={WIDTH}
                    height={HEIGHT}
                    fill="none"
                    stroke={state.color}
                    stroke-width={BORDER * 2}
                ></rect>
            </g>
        {/each}

        <!-- Each river's number, on the ribbon where it comes onto the board -->
        {#each sources as source (source.riverId)}
            <g transform="translate({source.x} {source.y})">
                <path
                    d={DROP}
                    fill={DROP_FILL}
                    stroke={RIVER}
                    stroke-width="2.2"
                    stroke-linejoin="round"
                ></path>
                <text
                    text-anchor="middle"
                    dominant-baseline="central"
                    y="4"
                    class="river-number"
                    fill={RIVER}>{RIVER_NUMBER[source.riverId]}</text
                >
            </g>
        {/each}

        <!-- State names along their land -->
        {#each stateNames as state (state.kingdomId)}
            {@const ink = letterInk(state.kingdomId)}
            {#each state.letters as letter, index (index)}
                <text
                    transform="translate({letter.x} {letter.y}) rotate({letter.angle})"
                    text-anchor="middle"
                    dominant-baseline="central"
                    class="state-letter"
                    fill={ink.fill}
                    stroke={ink.stroke}
                    stroke-width="2"
                    paint-order="stroke">{letter.letter}</text
                >
            {/each}
        {/each}

        <!-- Nation names, printed on the land: pieces stand on top of them, as wooden pieces do on
             the board, once an assimilated nation's land opens up. Only the First Akkadians'
             markers, there from the start, are kept clear of the name. -->
        {#each nations as nation (nation.id)}
            {@const label = nationLabel(nation.id)}
            <text
                transform="translate({label.x} {label.y}) rotate({label.angle})"
                text-anchor="middle"
                class="nation-label"
                class:on-canal={label.onCanal}
                fill={DARK}
                stroke={NAME_EDGE}
                stroke-width="3"
                stroke-linejoin="round"
                paint-order="stroke"
            >
                {#each label.lines as line, index (index)}
                    <tspan x="0" y={index * 25 + (label.onCanal ? -7 : 0)}>{line}</tspan>
                {/each}
            </text>
        {/each}

        <MapTokens {gameState} {colorOf} city="ur-city-board" canalInk={RIVER} flatRim {lowered} />
        <MarksLayer {marks} {path} {pumpWater} {onHex} />
    </g>
</svg>

<style>
    .state-letter {
        font-family: 'Ur Cinzel', serif;
        font-weight: 600;
        font-size: 46px;
    }
    .nation-label {
        font-family: 'Ur Ruqaa', 'Ur Cinzel', serif;
        font-size: 25px;
        letter-spacing: 0.03em;
    }
    .nation-label.on-canal {
        letter-spacing: 0.3em;
    }
    .river-number {
        font-family: 'Ur Garamond', serif;
        font-weight: 700;
        font-size: 21px;
    }
</style>

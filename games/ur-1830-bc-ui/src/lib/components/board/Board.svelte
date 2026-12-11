<script lang="ts">
    import type { Color } from '@tabletop/common'
    import {
        HEX_IDS,
        KINGDOMS,
        KingdomId,
        NATIONS,
        NationStatus,
        Terrain,
        WaterworkKind,
        canalEnds,
        hex,
        homeland,
        waterworkFigure,
        type HexId,
        type NationId,
        type UrGameState
    } from '@tabletop/ur-1830-bc'
    import type { HexMark } from '$lib/model/session.svelte.js'
    import MarksLayer from './MarksLayer.svelte'
    import {
        BOARD_HEIGHT,
        BOARD_WIDTH,
        HEX_RADIUS,
        MARGIN,
        hexCentre,
        hexEdges,
        hexPoints,
        riverStrokes,
        type Point
    } from '$lib/utils/hexGeometry.js'
    import {
        Ink,
        KingdomColor,
        KingdomInk,
        SealFill,
        SealInk,
        TerrainFill,
        TerrainMark
    } from '$lib/utils/palette.js'

    let {
        gameState,
        colorOf,
        initialOf,
        marks = new Map(),
        path = [],
        pumpWater = new Map(),
        onHex
    }: {
        gameState: UrGameState
        colorOf: (playerId: string) => Color | undefined
        initialOf: (playerId: string) => string
        // Hexes the player may press now, and how each is marked.
        marks?: Map<HexId, HexMark>
        // A canal being laid out.
        path?: HexId[]
        // Water the player is sending to each pump.
        pumpWater?: Map<HexId, number>
        onHex?: (hexId: HexId) => void
    } = $props()

    const PRINTED_CANALS = ['B5-C5', 'D2-E2', 'I7-I8', 'I8-I9']

    const edges = hexEdges()
    const rivers = riverStrokes()

    const borders = edges.filter(
        (edge) =>
            edge.neighbourId === undefined ||
            hex(edge.neighbourId).kingdom !== hex(edge.hexId).kingdom
    )

    function toward(point: Point, target: Point, distance: number): Point {
        const dx = target.x - point.x
        const dy = target.y - point.y
        const length = Math.hypot(dx, dy)
        return { x: point.x + (dx / length) * distance, y: point.y + (dy / length) * distance }
    }

    const borderLines = borders.flatMap((edge) =>
        [edge.hexId, edge.neighbourId]
            .filter((hexId): hexId is HexId => hexId !== undefined)
            .map((hexId) => {
                const centre = hexCentre(hexId)
                return {
                    a: toward(edge.from, centre, 4.5),
                    b: toward(edge.to, centre, 4.5),
                    color: KingdomColor[hex(hexId).kingdom]
                }
            })
    )

    // The ground round the map and the state names on it.
    const ground = Ink.earth
    const edgeInk = Ink.earthInk

    const canals = $derived(
        [...PRINTED_CANALS, ...gameState.canals].map((id) => {
            const [a, b] = canalEnds(id).map(hexCentre)
            return { id, a, b, printed: PRINTED_CANALS.includes(id) }
        })
    )

    const irrigated = $derived(new Set(gameState.rain?.irrigated.map((entry) => entry.hexId) ?? []))

    const nations = $derived(
        gameState.nations
            .filter((nation) => nation.status !== NationStatus.Dissolved)
            .map((nation) => ({ id: nation.id, hexIds: homeland(nation.id) }))
    )

    function nationLabelPoint(nationId: NationId) {
        const centres = homeland(nationId).map(hexCentre)
        const x = centres.reduce((sum, point) => sum + point.x, 0) / centres.length
        const y = centres.reduce((sum, point) => sum + point.y, 0) / centres.length
        return { x, y: y - HEX_RADIUS * 0.52 }
    }

    // The state names stand outside the board's edge, as printed.
    const EDGE_LABELS: { id: KingdomId; x: number; y: number; rotate: number }[] = [
        { id: KingdomId.Akkad, x: MARGIN.left + 6.2 * 104, y: 52, rotate: 0 },
        { id: KingdomId.Urartu, x: 46, y: MARGIN.top + 150, rotate: -90 },
        { id: KingdomId.Babylon, x: 46, y: MARGIN.top + 560, rotate: -90 },
        { id: KingdomId.Persia, x: BOARD_WIDTH - 44, y: MARGIN.top + 170, rotate: 90 },
        { id: KingdomId.Elam, x: BOARD_WIDTH - 44, y: MARGIN.top + 600, rotate: 90 },
        { id: KingdomId.Sumer, x: MARGIN.left + 3.6 * 104, y: BOARD_HEIGHT - 34, rotate: 0 }
    ]

    function sealColors(playerId: string) {
        const color = colorOf(playerId)
        return {
            fill: (color && SealFill[color]) ?? '#888',
            ink: (color && SealInk[color]) ?? Ink.bitumen
        }
    }

    function figureText(era: number, kind: WaterworkKind) {
        return String(waterworkFigure(era, kind))
    }
</script>

<svg
    viewBox="0 0 {BOARD_WIDTH} {BOARD_HEIGHT}"
    width={BOARD_WIDTH}
    height={BOARD_HEIGHT}
    class="block"
    role="img"
    aria-label="The land between the rivers"
>
    <defs>
        <!-- Akkadian art draws mountains as scales. -->
        <symbol id="ur-hills" viewBox="-30 -30 60 60">
            <g fill="none" stroke-width="2.6" stroke-linecap="round">
                <path d="M-24,4 a8,8 0 0 1 16,0 a8,8 0 0 1 16,0 a8,8 0 0 1 16,0"></path>
                <path d="M-16,-8 a8,8 0 0 1 16,0 a8,8 0 0 1 16,0"></path>
                <path d="M-8,-20 a8,8 0 0 1 16,0"></path>
                <path d="M-32,16 a8,8 0 0 1 16,0 a8,8 0 0 1 16,0 a8,8 0 0 1 16,0 a8,8 0 0 1 16,0"
                ></path>
            </g>
        </symbol>
        <symbol id="ur-palm" viewBox="-30 -30 60 60">
            <path d="M0,24 C1,10 1,-4 0,-14" fill="none" stroke-width="3.4" stroke-linecap="round"
            ></path>
            <g fill="none" stroke-width="3" stroke-linecap="round">
                <path d="M0,-14 C-8,-20 -16,-18 -22,-10"></path>
                <path d="M0,-14 C-6,-24 -14,-26 -20,-24"></path>
                <path d="M0,-14 C8,-20 16,-18 22,-10"></path>
                <path d="M0,-14 C6,-24 14,-26 20,-24"></path>
                <path d="M0,-14 C1,-22 -1,-28 -4,-30"></path>
            </g>
        </symbol>
        <symbol id="ur-grass" viewBox="-30 -30 60 60">
            <g fill="none" stroke-width="2.6" stroke-linecap="round">
                <path d="M-18,10 l-4,-12 M-15,10 l0,-14 M-12,10 l4,-11"></path>
                <path d="M6,-4 l-4,-12 M9,-4 l0,-14 M12,-4 l4,-11"></path>
                <path d="M2,22 l-3,-9 M4,22 l0,-11 M6,22 l3,-8"></path>
            </g>
        </symbol>
        <symbol id="ur-sand" viewBox="-30 -30 60 60">
            <g stroke="none">
                {#each [[-16, -12], [4, -18], [16, -4], [-8, 2], [10, 12], [-20, 14], [0, 20], [22, 20], [-2, -6]] as [x, y]}
                    <circle cx={x} cy={y} r="2.2"></circle>
                {/each}
            </g>
        </symbol>
        <!-- A ziggurat in four stages. -->
        <symbol id="ur-ziggurat" viewBox="-30 -30 60 60">
            <path
                d="M-26,22 h52 v-8 h-6 v-9 h-7 v-9 h-7 v-9 h-12 v9 h-7 v9 h-7 v9 h-6 z"
                stroke="none"
            ></path>
            <path d="M-2,22 v-12 h4 v12" fill={Ink.shell} stroke="none"></path>
        </symbol>
    </defs>

    <rect width={BOARD_WIDTH} height={BOARD_HEIGHT} fill={ground}></rect>

    <!-- The land -->
    {#each HEX_IDS as hexId (hexId)}
        {@const definition = hex(hexId)}
        {@const centre = hexCentre(hexId)}
        <polygon
            id="ur-hex-{hexId}"
            points={hexPoints(hexId)}
            fill={TerrainFill[definition.terrain]}
        ></polygon>
        {#if definition.terrain !== Terrain.River}
            {@const symbol =
                definition.terrain === Terrain.Hills
                    ? 'ur-hills'
                    : definition.terrain === Terrain.Forest
                      ? 'ur-palm'
                      : definition.terrain === Terrain.Savannah
                        ? 'ur-grass'
                        : 'ur-sand'}
            <use
                href="#{symbol}"
                x={centre.x - 34}
                y={centre.y - 40}
                width="68"
                height="68"
                stroke={TerrainMark[definition.terrain]}
                fill={TerrainMark[definition.terrain]}
                opacity="0.75"
            ></use>
        {/if}
    {/each}

    <!-- Hex sides -->
    <g stroke={Ink.bitumen} stroke-opacity="0.35" stroke-width="1.2">
        {#each edges as edge, index (index)}
            <line x1={edge.from.x} y1={edge.from.y} x2={edge.to.x} y2={edge.to.y}></line>
        {/each}
    </g>

    <!-- Rivers -->
    <g fill="none" stroke={Ink.river} stroke-linecap="round" stroke-linejoin="round">
        {#each rivers as river (river.id)}
            <path d={river.d} stroke-width={river.width}></path>
        {/each}
    </g>

    <!-- Independent nations -->
    {#each nations as nation (nation.id)}
        {#each nation.hexIds as hexId (hexId)}
            <polygon
                points={hexPoints(hexId, HEX_RADIUS - 7)}
                fill="none"
                stroke={Ink.carnelian}
                stroke-width="2.4"
                stroke-dasharray="7 5"
            ></polygon>
        {/each}
        {@const label = nationLabelPoint(nation.id)}
        <text x={label.x} y={label.y} text-anchor="middle" class="nation-label" fill={Ink.carnelian}
            >{NATIONS[nation.id].name}</text
        >
    {/each}

    <!-- Canals -->
    <g stroke-linecap="round">
        {#each canals as canal (canal.id)}
            <line
                x1={canal.a.x}
                y1={canal.a.y}
                x2={canal.b.x}
                y2={canal.b.y}
                stroke={Ink.canal}
                stroke-width="6"
            ></line>
        {/each}
    </g>

    <!-- State borders: each state outlines its own side of the line -->
    <g stroke-width="6" stroke-linecap="round">
        {#each borderLines as line, index (index)}
            <line x1={line.a.x} y1={line.a.y} x2={line.b.x} y2={line.b.y} stroke={line.color}
            ></line>
        {/each}
    </g>

    <!-- Cities -->
    {#each HEX_IDS.filter((hexId) => hex(hexId).city) as hexId (hexId)}
        {@const centre = hexCentre(hexId)}
        <use
            href="#ur-ziggurat"
            x={centre.x - 22}
            y={centre.y - 44}
            width="44"
            height="44"
            fill={Ink.bitumen}
        ></use>
    {/each}

    <!-- Irrigated land -->
    {#each [...irrigated] as hexId (hexId)}
        {@const centre = hexCentre(hexId)}
        <path
            d="M{centre.x + 22},{centre.y -
                30} c-6,9 -9,13 -9,17 a9,9 0 0 0 18,0 c0,-4 -3,-8 -9,-17 z"
            fill={Ink.canal}
            stroke={Ink.shell}
            stroke-width="2"
        ></path>
    {/each}

    <!-- Waterworks -->
    {#each gameState.waterworks as waterwork (waterwork.hexId)}
        {@const centre = hexCentre(waterwork.hexId)}
        {@const fill = KingdomColor[waterwork.kingdomId]}
        {@const ink = KingdomInk[waterwork.kingdomId]}
        {#if waterwork.kind === WaterworkKind.Reservoir}
            <circle cx={centre.x} cy={centre.y} r="17" {fill} stroke={Ink.bitumen} stroke-width="2"
            ></circle>
        {:else}
            <path
                d="M{centre.x - 17},{centre.y + 15} L{centre.x},{centre.y - 19} L{centre.x +
                    17},{centre.y + 15} z"
                {fill}
                stroke={Ink.bitumen}
                stroke-width="2"
                stroke-linejoin="round"
            ></path>
        {/if}
        <text
            x={centre.x}
            y={centre.y + (waterwork.kind === WaterworkKind.Reservoir ? 7 : 11)}
            text-anchor="middle"
            class="figure"
            fill={ink}>{figureText(waterwork.era, waterwork.kind)}</text
        >
    {/each}

    <!-- Seals: a player's seal pressed on their land; sold land keeps it face down -->
    {#each Object.entries(gameState.land) as [hexId, marker] (hexId)}
        {@const centre = hexCentre(hexId)}
        {@const colors = sealColors(marker.playerId)}
        {@const x = centre.x - 16}
        {@const y = centre.y + 17}
        {#if marker.flipped}
            <rect
                {x}
                {y}
                width="32"
                height="22"
                rx="3"
                fill={Ink.clayDark}
                stroke={Ink.bitumen}
                stroke-width="1.5"
            ></rect>
            <g clip-path="url(#ur-seal-clip-{hexId})">
                <clipPath id="ur-seal-clip-{hexId}">
                    <rect {x} {y} width="32" height="22" rx="3"></rect>
                </clipPath>
                {#each [-24, -12, 0, 12, 24, 36] as offset (offset)}
                    <line
                        x1={x + offset}
                        y1={y + 22}
                        x2={x + offset + 22}
                        y2={y}
                        stroke={colors.fill}
                        stroke-width="4"
                    ></line>
                {/each}
            </g>
        {:else}
            <rect
                {x}
                {y}
                width="32"
                height="22"
                rx="3"
                fill={colors.fill}
                stroke={Ink.bitumen}
                stroke-width="1.5"
            ></rect>
            <line
                x1={x + 4}
                y1={y + 4}
                x2={x + 28}
                y2={y + 4}
                stroke={colors.ink}
                stroke-width="1"
                opacity="0.6"
            ></line>
            <line
                x1={x + 4}
                y1={y + 18}
                x2={x + 28}
                y2={y + 18}
                stroke={colors.ink}
                stroke-width="1"
                opacity="0.6"
            ></line>
            <text x={centre.x} y={y + 16} text-anchor="middle" class="seal" fill={colors.ink}
                >{initialOf(marker.playerId)}</text
            >
        {/if}
    {/each}

    <MarksLayer {marks} {path} {pumpWater} {onHex} />

    <!-- State names -->
    {#each EDGE_LABELS as label (label.id)}
        <text
            transform="translate({label.x} {label.y}) rotate({label.rotate})"
            text-anchor="middle"
            dominant-baseline="middle"
            class="state-name"
            fill={edgeInk}
        >
            {KINGDOMS[label.id].name}
            <tspan class="state-number" dx="10">({KINGDOMS[label.id].number})</tspan>
        </text>
    {/each}
</svg>

<style>
    .state-name {
        font-family: 'Ur Cinzel', serif;
        font-weight: 700;
        font-size: 44px;
        letter-spacing: 0.06em;
    }
    .state-number {
        font-size: 24px;
    }
    .nation-label {
        font-family: 'Ur Cinzel', serif;
        font-weight: 700;
        font-size: 15px;
        letter-spacing: 0.04em;
    }
    .figure {
        font-family: 'Ur Inter', sans-serif;
        font-weight: 800;
        font-size: 19px;
    }
    .seal {
        font-family: 'Ur Cinzel', serif;
        font-weight: 800;
        font-size: 13px;
    }
</style>

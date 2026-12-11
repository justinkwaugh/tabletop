<script lang="ts" module>
    // The second edition's board runs its map close to the land; the pencil one leaves the
    // margin round it.
    export const BOARD_MAP_CROP = 64
</script>

<script lang="ts">
    import type { Color } from '@tabletop/common'
    import {
        HEX_IDS,
        KINGDOMS,
        KINGDOM_IDS,
        NATIONS,
        NationStatus,
        hex,
        homeland,
        type HexId,
        KingdomId,
        type NationId,
        type UrGameState
    } from '@tabletop/ur-1830-bc'
    import type { HexMark } from '$lib/model/session.svelte.js'
    import {
        BOARD_HEIGHT,
        BOARD_WIDTH,
        HEX_RADIUS,
        hexCentre,
        hexEdges,
        hexPoints,
        riverStrokes,
        type Point
    } from '$lib/utils/hexGeometry.js'
    import { Ink, KingdomColor } from '$lib/utils/palette.js'
    import { ART_TILE, TERRAIN_ART, terrainFill, type Art } from '$lib/utils/boardArt.js'
    import MarksLayer from './MarksLayer.svelte'
    import MapTokens from './MapTokens.svelte'

    // The land between the rivers as the printed board draws it, in one of two hands: the second
    // edition's flat colours with drawn terrain and broad rivers, or coloured pencil on paper.
    // Either way the states are ruled off in their colours and named across their land.
    let {
        gameState,
        colorOf,
        marks = new Map(),
        path = [],
        pumpWater = new Map(),
        onHex,
        art = 'board'
    }: {
        art?: Art
        gameState: UrGameState
        colorOf: (playerId: string) => Color | undefined
        marks?: Map<HexId, HexMark>
        path?: HexId[]
        pumpWater?: Map<HexId, number>
        onHex?: (hexId: HexId) => void
    } = $props()

    // How each hand draws the things laid over the land.
    const HAND = {
        board: {
            ground: '#764744',
            riverInk: '#2a3f8c',
            riverBody: '#4f8fdb',
            riverLine: undefined,
            riverScale: 2,
            canal: '#22337a',
            hexSide: { stroke: '#2b2420', opacity: 0.22, width: 1 },
            border: { width: 3, inset: 2.5 },
            nationInk: '#2b2420',
            nationDot: 3,
            nationLabel: { fill: '#fbf6ea', stroke: '#2b2420' }
        },
        pencil: {
            ground: Ink.earth,
            riverInk: '#30418f',
            riverBody: '#4459b0',
            riverLine: '#8d9fe0',
            riverScale: 1,
            canal: '#2c3a86',
            hexSide: { stroke: '#7d7a70', opacity: 0.35, width: 1.3 },
            border: { width: 5, inset: 3.5 },
            nationInk: '#cc4f7d',
            nationDot: 4,
            nationLabel: { fill: '#5b4a46', stroke: 'none' }
        }
    } as const
    const hand = $derived(HAND[art])
    const crop = 0

    // On the second edition's board the state names are pale letters edged in the state's colour;
    // Sumer's yellow would not show as an edge, so its letters are yellow edged in dark.
    function letterInk(kingdomId: KingdomId) {
        if (art === 'pencil') return { fill: KingdomColor[kingdomId], stroke: 'none' }
        if (kingdomId === KingdomId.Sumer)
            return { fill: KingdomColor[kingdomId], stroke: '#5a4510' }
        return { fill: '#fbf6ea', stroke: KingdomColor[kingdomId] }
    }

    const edges = hexEdges()
    const rivers = riverStrokes()

    function toward(point: Point, target: Point, distance: number): Point {
        const dx = target.x - point.x
        const dy = target.y - point.y
        const length = Math.hypot(dx, dy)
        return { x: point.x + (dx / length) * distance, y: point.y + (dy / length) * distance }
    }

    const borderLines = $derived(
        edges
            .filter(
                (edge) =>
                    edge.neighbourId === undefined ||
                    hex(edge.neighbourId).kingdom !== hex(edge.hexId).kingdom
            )
            .flatMap((edge) =>
                [edge.hexId, edge.neighbourId]
                    .filter((hexId): hexId is HexId => hexId !== undefined)
                    .map((hexId) => {
                        const centre = hexCentre(hexId)
                        return {
                            a: toward(edge.from, centre, hand.border.inset),
                            b: toward(edge.to, centre, hand.border.inset),
                            color: KingdomColor[hex(hexId).kingdom]
                        }
                    })
            )
    )

    // Each state's name is spelled out across its land, letter by letter, along the line its
    // areas run.
    function stateLetters(kingdomId: KingdomId) {
        const centres = HEX_IDS.filter((hexId) => hex(hexId).kingdom === kingdomId).map(hexCentre)
        const mx = centres.reduce((sum, point) => sum + point.x, 0) / centres.length
        const my = centres.reduce((sum, point) => sum + point.y, 0) / centres.length
        let sxx = 0
        let sxy = 0
        let syy = 0
        for (const point of centres) {
            sxx += (point.x - mx) ** 2
            sxy += (point.x - mx) * (point.y - my)
            syy += (point.y - my) ** 2
        }
        const angle = 0.5 * Math.atan2(2 * sxy, sxx - syy)
        let ux = Math.cos(angle)
        let uy = Math.sin(angle)
        if (ux < -0.2 || (Math.abs(ux) <= 0.2 && uy < 0)) {
            ux = -ux
            uy = -uy
        }
        const along = centres.map((point) => (point.x - mx) * ux + (point.y - my) * uy)
        const from = Math.min(...along) * 0.8
        const to = Math.max(...along) * 0.8
        const name = KINGDOMS[kingdomId].name.toUpperCase()
        return [...name].map((letter, index) => {
            const t = name.length === 1 ? 0.5 : index / (name.length - 1)
            const distance = from + (to - from) * t
            return { letter, x: mx + ux * distance, y: my + uy * distance }
        })
    }

    const stateNames = KINGDOM_IDS.map((kingdomId) => ({
        kingdomId,
        letters: stateLetters(kingdomId)
    }))

    const nations = $derived(
        gameState.nations
            .filter((nation) => nation.status !== NationStatus.Dissolved)
            .map((nation) => ({ id: nation.id, hexIds: homeland(nation.id) }))
    )

    function nationLabelPoint(nationId: NationId) {
        const centres = homeland(nationId).map(hexCentre)
        const x = centres.reduce((sum, point) => sum + point.x, 0) / centres.length
        const y = centres.reduce((sum, point) => sum + point.y, 0) / centres.length
        return { x, y: y - HEX_RADIUS * 0.45 }
    }
</script>

<svg
    viewBox="{crop} {crop} {BOARD_WIDTH - 2 * crop} {BOARD_HEIGHT - 2 * crop}"
    width={BOARD_WIDTH - 2 * crop}
    height={BOARD_HEIGHT - 2 * crop}
    class="block"
    role="img"
    aria-label="The land between the rivers"
>
    <defs>
        {#each Object.entries(TERRAIN_ART[art]) as [terrain, texture] (terrain)}
            <pattern
                id="ur-{art}-{terrain}"
                patternUnits="userSpaceOnUse"
                width={ART_TILE}
                height={ART_TILE}
            >
                <rect width={ART_TILE} height={ART_TILE} fill={texture.paper}></rect>
                <g fill="none" stroke={texture.shade} stroke-linecap="round">
                    {#each texture.streaks as streak, index (index)}
                        <path
                            d={streak}
                            stroke-width={4 + (index % 3)}
                            opacity={0.55 + (index % 4) * 0.1}
                        ></path>
                    {/each}
                </g>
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
        <!-- A city on the second edition's board: a pale square on a little stand. -->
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
        <!-- A city: a ziggurat seen from above, its terraces stepping in. -->
        <symbol id="ur-city" viewBox="-30 -30 60 60">
            <rect
                x="-27"
                y="-27"
                width="54"
                height="54"
                fill="#d6b07a"
                stroke="#7a5532"
                stroke-width="2"
            ></rect>
            <rect
                x="-19"
                y="-19"
                width="38"
                height="38"
                fill="#e6c995"
                stroke="#7a5532"
                stroke-width="1.6"
            ></rect>
            <rect
                x="-11"
                y="-11"
                width="22"
                height="22"
                fill="#f3e2b8"
                stroke="#7a5532"
                stroke-width="1.4"
            ></rect>
            <path d="M-4,27 v-8 M4,27 v-8 M-4,19 h8" stroke="#7a5532" stroke-width="1.4" fill="none"
            ></path>
        </symbol>
    </defs>

    <rect width={BOARD_WIDTH} height={BOARD_HEIGHT} fill={hand.ground}></rect>

    <!-- The land -->
    {#each HEX_IDS as hexId (hexId)}
        <polygon
            id="ur-hex-{hexId}"
            points={hexPoints(hexId)}
            fill={terrainFill(art, hex(hexId).terrain)}
        ></polygon>
    {/each}

    <!-- Hex sides, faint -->
    <g
        stroke={hand.hexSide.stroke}
        stroke-opacity={hand.hexSide.opacity}
        stroke-width={hand.hexSide.width}
    >
        {#each edges as edge, index (index)}
            <line x1={edge.from.x} y1={edge.from.y} x2={edge.to.x} y2={edge.to.y}></line>
        {/each}
    </g>

    <!-- Rivers: a dark band with a lighter body -->
    <g fill="none" stroke-linecap="round" stroke-linejoin="round">
        {#each rivers as river (river.id)}
            <path
                d={river.d}
                stroke={hand.riverInk}
                stroke-width={river.width * hand.riverScale + 2}
            ></path>
            <path
                d={river.d}
                stroke={hand.riverBody}
                stroke-width={river.width * hand.riverScale - 6}
            ></path>
            {#if hand.riverLine}
                <path d={river.d} stroke={hand.riverLine} stroke-width="1.3"></path>
            {/if}
        {/each}
    </g>

    <!-- State names, across their land -->
    {#each stateNames as state (state.kingdomId)}
        {@const ink = letterInk(state.kingdomId)}
        {#each state.letters as letter, index (index)}
            <text
                x={letter.x}
                y={letter.y}
                text-anchor="middle"
                dominant-baseline="central"
                class="state-letter {art}"
                fill={ink.fill}
                stroke={ink.stroke}
                stroke-width="2.5"
                paint-order="stroke">{letter.letter}</text
            >
        {/each}
    {/each}

    <!-- Independent nations: a dotted outline and the name -->
    {#each nations as nation (nation.id)}
        {#each nation.hexIds as hexId (hexId)}
            <polygon
                points={hexPoints(hexId, HEX_RADIUS - 7)}
                fill="none"
                stroke={hand.nationInk}
                stroke-width={hand.nationDot}
                stroke-linecap="round"
                stroke-dasharray="0 9"
            ></polygon>
        {/each}
        {@const label = nationLabelPoint(nation.id)}
        <text
            x={label.x}
            y={label.y}
            text-anchor="middle"
            class="nation-label {art}"
            fill={hand.nationLabel.fill}
            stroke={hand.nationLabel.stroke}
            stroke-width="3"
            paint-order="stroke">{NATIONS[nation.id].name.toUpperCase()}</text
        >
    {/each}

    <!-- State borders: each state rules off its own side of the line -->
    <g stroke-width="5" stroke-linecap="round">
        {#each borderLines as line, index (index)}
            <line x1={line.a.x} y1={line.a.y} x2={line.b.x} y2={line.b.y} stroke={line.color}
            ></line>
        {/each}
    </g>

    <MapTokens
        {gameState}
        {colorOf}
        city={art === 'board' ? 'ur-city-board' : 'ur-city'}
        canalInk={hand.canal}
        canalCore="#6b9be6"
    />

    <MarksLayer {marks} {path} {pumpWater} {onHex} />
</svg>

<style>
    .state-letter {
        font-family: 'Ur Cinzel', serif;
        font-weight: 700;
        font-size: 50px;
        opacity: 0.9;
    }
    .state-letter.board {
        font-size: 58px;
        opacity: 1;
        letter-spacing: 0;
    }
    .nation-label.board {
        font-size: 19px;
    }
    .nation-label {
        font-family: 'Ur Cinzel', serif;
        font-weight: 700;
        font-size: 15px;
        letter-spacing: 0.12em;
    }
</style>

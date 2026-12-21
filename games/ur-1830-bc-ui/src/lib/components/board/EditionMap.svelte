<script lang="ts">
    import { CentralShift, centredBaseline } from '$lib/utils/textBaseline.js'
    import type { Color } from '@tabletop/common'
    import {
        KINGDOMS,
        NATIONS,
        NationStatus,
        Terrain,
        hex,
        homeland,
        type CanalId,
        type HexId,
        type NationId,
        type UrGameState
    } from '@tabletop/ur-1830-bc'
    import type { HexMark, Spotlight } from '$lib/model/session.svelte.js'
    import { BOARD_TERRAIN, ART_TILE } from '$lib/utils/boardArt.js'
    import {
        MAP_FRAME,
        RIVER_NUMBER,
        areasOutline,
        cellPoints,
        riverStrokes,
        type MapCell
    } from '$lib/utils/hexGeometry.js'
    import {
        CANAL_WIDTH,
        MAP_CELLS,
        RIVER_WIDTH,
        canalLines,
        cellPath,
        fishPlaces,
        nationLabel,
        nationLand,
        nationRim,
        riverNumberPlaces,
        stateOutlines
    } from '$lib/utils/mapLayout.js'
    import { DIM, StateColor } from '$lib/utils/palette.js'
    import MapTokens from './MapTokens.svelte'
    import MapGround from './MapGround.svelte'
    import CostTags from './CostTags.svelte'
    import SeaForecast from './SeaForecast.svelte'
    import MarkersLayer from './MarkersLayer.svelte'
    import WaterLayer from './WaterLayer.svelte'
    import MarksLayer, { choiceWash } from './MarksLayer.svelte'
    import TracedCanals from './TracedCanals.svelte'

    // The land between the rivers as the second edition (2025) board draws it: a rectangle of flat
    // land colours with their small drawings, a dark river ribbon with its flow marked, the states
    // ruled off and edged in their colours and named along their land.
    let {
        gameState,
        colorOf,
        nameOf,
        marks = new Map(),
        trace = [],
        traceCanals = [],
        path = [],
        pumpWater = new Map(),
        onHex,
        spotlight,
        still = false
    }: {
        gameState: UrGameState
        colorOf: (playerId: string) => Color | undefined
        nameOf: (playerId: string) => string
        marks?: Map<HexId, HexMark>
        trace?: HexId[]
        // The canals the history's step dug, lit over everything else.
        traceCanals?: readonly CanalId[]
        path?: HexId[]
        pumpWater?: Map<HexId, number>
        onHex?: (hexId: HexId) => void
        spotlight?: Spotlight
        // A past position: drawn as it stood, with none of the live table's motion or water.
        still?: boolean
    } = $props()

    // A second map on the page, a past position, names its state-drawn masks apart from the live
    // map's, which share the page's id space.
    const uid = $props.id()
    const ids = $derived(still ? `${uid}-` : '')

    const WIDTH = MAP_FRAME.right - MAP_FRAME.left
    const HEIGHT = MAP_FRAME.bottom - MAP_FRAME.top

    const RIVER = '#33478f'
    const RIVER_LINE = '#a9b9e3'
    const FISH_INK = '#bcc8e8'
    // A slim fish swimming right: pointed nose, a small fin on the back and one below, a forked
    // tail.
    const FISH =
        'M15,0 C12,-2.6 5,-3.9 -2,-3.7 L-9,-2.2 L-14,-5 L-12.2,0 L-14,5 L-9,2.2 C-3,3.6 7,3.4 15,0 Z ' +
        'M3,-3.8 L-1,-6.6 L-4,-3.6 Z M-2,3.4 L-5,5.6 L-6,3 Z'
    const DARK = '#2b2420'
    // A pale edge behind the nation names, so they read on dark forest and over canals.
    const NAME_EDGE = 'rgba(247, 244, 238, 0.72)'

    const cells = MAP_CELLS
    const terrainOf = (cell: MapCell) => hex(cell.hexId ?? cell.nearest).terrain

    // Each state's border line is drawn twice as wide as it shows and clipped to the state, so
    // two states' colours lie side by side where they meet.
    const BORDER = 4.5
    const states = stateOutlines().map((outline) => ({
        ...outline,
        color: StateColor[outline.kingdomId]
    }))

    const rivers = riverStrokes()
    const fish = fishPlaces()
    const sources = riverNumberPlaces()

    // The half areas at the sides, never in play, stay dimmed while a choice is made.
    const markAreas = cells
        .filter((cell) => cell.hexId !== undefined)
        .map((cell) => ({ hexId: cell.nearest, points: cellPoints(cell.centre) }))
    const choosingWash = $derived(choiceWash(marks, markAreas))
    const offMap = cells
        .filter((cell) => cell.hexId === undefined)
        .map(cellPath)
        .join(' ')

    const spotlightLand = $derived.by(() => {
        if (!spotlight) return undefined
        if ('nationId' in spotlight) return nationLand(spotlight.nationId)
        return states.find((state) => state.kingdomId === spotlight.kingdomId)?.areas
    })

    // A past position dims everything but where its step happened, so the eye finds it.
    const traceLand = $derived(
        still && trace.length + traceCanals.length > 0 ? areasOutline(trace) : undefined
    )

    function areaTitle(hexId: HexId) {
        const area = hex(hexId)
        const state = KINGDOMS[area.kingdom].name
        if (area.terrain === Terrain.River) return `${state} · river`
        const nation = area.nation
            ? gameState.nations.find((candidate) => candidate.id === area.nation)
            : undefined
        if (nation && nation.status === NationStatus.Independent)
            return `${state} · ${NATIONS[nation.id].name}`
        const owner = gameState.land[hexId]?.playerId
        return owner ? `${state} · ${nameOf(owner)}’s land` : state
    }

    const nations = $derived(
        gameState.nations
            .filter((nation) => nation.status !== NationStatus.Dissolved)
            .map((nation) => ({ id: nation.id, hexIds: new Set<HexId>(homeland(nation.id)) }))
    )

    // The First Akkadians' markers sit a little lower, clear of the name across their land.
    const lowered = $derived(
        new Set<string>(
            nations.flatMap((nation) => {
                const label = nationLabel(nation.id)
                return label.onCanal || nation.hexIds.size === 1 ? [] : [...nation.hexIds]
            })
        )
    )
</script>

{#snippet nationName(
    nationId: NationId,
    fill: string,
    stroke: string,
    strokeWidth: number,
    hidden: boolean
)}
    {@const label = nationLabel(nationId)}
    <text
        transform="translate({label.x} {label.y}) rotate({label.angle})"
        text-anchor="middle"
        class="nation-label"
        class:on-canal={label.onCanal}
        {fill}
        {stroke}
        stroke-width={strokeWidth || undefined}
        stroke-linejoin="round"
        aria-hidden={hidden ? 'true' : undefined}
    >
        {#each label.lines as line, index (index)}
            <tspan x="0" y={index * 25 + (label.onCanal ? -7 : 0)}>{line}</tspan>
        {/each}
    </text>
{/snippet}

<svg
    viewBox="{MAP_FRAME.left} {MAP_FRAME.top} {WIDTH} {HEIGHT}"
    width={WIDTH}
    height={HEIGHT}
    class="edition-map block"
    overflow="visible"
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
        {#each states as state (state.kingdomId)}
            <clipPath id="{ids}ur-state-{state.kingdomId}">
                <path d={state.land}></path>
            </clipPath>
        {/each}
        <mask
            id="{ids}ur-border-gaps"
            maskUnits="userSpaceOnUse"
            x={MAP_FRAME.left}
            y={MAP_FRAME.top}
            width={WIDTH}
            height={HEIGHT}
        >
            <rect x={MAP_FRAME.left} y={MAP_FRAME.top} width={WIDTH} height={HEIGHT} fill="white"
            ></rect>
            <g fill="none" stroke="black" stroke-linecap="round" stroke-linejoin="round">
                {#each rivers as river (river.id)}
                    <path d={river.d} stroke-width={RIVER_WIDTH}></path>
                {/each}
                <!-- The nation names, with a little room round the letters -->
                {#each nations as nation (nation.id)}
                    {@render nationName(nation.id, 'black', 'black', 8, true)}
                {/each}
                {#each canalLines(gameState.canals) as canal (canal.id)}
                    <line
                        x1={canal.a.x}
                        y1={canal.a.y}
                        x2={canal.b.x}
                        y2={canal.b.y}
                        stroke-width={CANAL_WIDTH}
                    ></line>
                {/each}
            </g>
        </mask>
        <clipPath id="{ids}ur-board-frame">
            <rect x={MAP_FRAME.left} y={MAP_FRAME.top} width={WIDTH} height={HEIGHT}></rect>
        </clipPath>
    </defs>

    <g clip-path="url(#{ids}ur-board-frame)">
        <!-- The land, out to the frame -->
        {#each cells as cell, index (index)}
            <polygon
                id={cell.hexId ? `${ids}ur-hex-${cell.hexId}` : undefined}
                points={cellPoints(cell.centre)}
                fill="url(#ur-board-{terrainOf(cell)})"
                stroke={DARK}
                stroke-opacity="0.35"
                stroke-width="1.2"
            ></polygon>
        {/each}

        <MapGround {gameState} canalInk={RIVER} />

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

        <!-- The half areas at the sides, outside the game -->
        <path d={offMap} fill={DIM} pointer-events="none"></path>

        <!-- Each river's number, on the water beside it near its source -->
        {#each sources as source (source.riverId)}
            <g transform="translate({source.at.x} {source.at.y})">
                <title>River {RIVER_NUMBER[source.riverId]}: the order the rivers flow in</title>
                <text
                    text-anchor="middle"
                    y={centredBaseline(1, 22, CentralShift.garamond)}
                    class="river-order"
                    fill={RIVER}>{RIVER_NUMBER[source.riverId]}</text
                >
            </g>
        {/each}

        <!-- Nation names, printed on the land: pieces stand on top of them, as wooden pieces do on
             the board, once an assimilated nation's land opens up. Only the First Akkadians'
             markers, there from the start, are kept clear of the name.
             The edge round the letters is its own text underneath: WebKit paints letter-spaced
             text a letter at a time, so a stroke drawn with paint-order would cover part of each
             letter before it. -->
        {#each nations as nation (nation.id)}
            {@render nationName(nation.id, 'none', NAME_EDGE, 3, true)}
            {@render nationName(nation.id, DARK, 'none', 0, false)}
        {/each}

        {#each cells as cell (cell.hexId ?? `${cell.centre.x},${cell.centre.y}`)}
            <polygon points={cellPoints(cell.centre)} fill="transparent">
                <title>{areaTitle(cell.nearest)}</title>
            </polygon>
        {/each}

        <MapTokens {gameState} />
        <MarkersLayer {lowered} still={still ? { state: gameState, colorOf } : undefined} />
    </g>
    <!-- The washes dim the areas out of a choice and the map around a spotlit state or nation;
         the water stays bright over them -->
    {#if choosingWash}
        <path
            class="press-marks choice-wash"
            d={choosingWash}
            fill={DIM}
            clip-path="url(#{ids}ur-board-frame)"
            pointer-events="none"
        ></path>
    {/if}
    {#if traceLand !== undefined}
        <path
            class="trace-wash"
            d="M{MAP_FRAME.left},{MAP_FRAME.top} h{WIDTH} v{HEIGHT} h{-WIDTH} Z {traceLand}"
            fill="rgba(20, 12, 8, 0.5)"
            fill-rule="evenodd"
            clip-path="url(#{ids}ur-board-frame)"
            pointer-events="none"
        ></path>
    {/if}
    {#if spotlightLand}
        <path
            class="spotlight-wash"
            d="M{MAP_FRAME.left},{MAP_FRAME.top} h{WIDTH} v{HEIGHT} h{-WIDTH} Z {spotlightLand}"
            fill="rgba(20, 12, 8, 0.5)"
            fill-rule="evenodd"
            clip-path="url(#{ids}ur-board-frame)"
            pointer-events="none"
        ></path>
    {/if}
    <!-- State borders, and the frame where each state meets it: over the washes, so a dimmed
         state keeps its border, and cut away where the rivers and canals cross, so those run
         over it -->
    <g clip-path="url(#{ids}ur-board-frame)" mask="url(#{ids}ur-border-gaps)" pointer-events="none">
        {#each states as state (state.kingdomId)}
            <g clip-path="url(#{ids}ur-state-{state.kingdomId})">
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
    </g>
    <!-- The water may hang off the board's edge: a drop at a river's source, the sea's figure -->
    {#if !still}
        <WaterLayer ink={RIVER} />
        <SeaForecast />
    {/if}
    <g clip-path="url(#{ids}ur-board-frame)">
        {#if traceCanals.length > 0}
            <TracedCanals {gameState} canals={traceCanals} canalInk={RIVER} />
        {/if}
        {#if !still}<CostTags />{/if}
        <MarksLayer {marks} {trace} {path} {pumpWater} {onHex} />
    </g>
</svg>

<style>
    /* Above the side columns, so the water hanging off the map's edge shows over them. */
    .edition-map {
        position: relative;
        z-index: 1;
    }
    .nation-label {
        font-family: 'Ur Ruqaa', 'Ur Cinzel', serif;
        font-size: 25px;
        letter-spacing: 0.03em;
    }
    .nation-label.on-canal {
        letter-spacing: 0.3em;
    }
    .river-order {
        font-family: 'Ur Garamond', serif;
        font-weight: 700;
        font-size: 22px;
    }
</style>

<script lang="ts">
    import type { HexId } from '@tabletop/ride-the-rails'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { loadGround, type GroundData } from '$lib/ground/groundData.js'
    import { ATLAS, atlasNameText } from '$lib/utils/atlasLook.js'
    import { hexCenter, hexPoints, pointText } from '$lib/utils/boardGeometry.js'
    import {
        atlasPaint,
        BOARD_LOOK,
        CITY_CENTRE_INSET,
        hexPaint,
        takesTerrain,
        type HexPaint
    } from '$lib/utils/boardLook.js'
    import { MOUNTAIN_PEAK } from '$lib/utils/cityMarks.js'
    import { insetCellPoints } from '$lib/utils/pickMarks.js'
    import {
        ALPS_HATCH,
        alpsHatchPath,
        ENTRY_RING,
        entryRingSides,
        BUFFER_STOP,
        bufferStopSpots
    } from '$lib/utils/terrainMarks.js'

    type GroundHex = { hexId: HexId; paint: HexPaint }
    type Edge = { stroke: string; width: number; opacity: number }

    const gameSession = getGameSession()

    // Displayed Game State: the shown state's map, each hex one outline round its cells.
    const board = $derived(gameSession.boardFrame)
    // The player's own ground (BOARD_LOOK.ground is the default), drawn by these same layers.
    const atlas = $derived(gameSession.boardLook === 'atlas')
    // Each map's atlas ground is its own chunk, loaded with the map.
    const atlasGround = $derived(atlas ? loadGround(board.mapId) : undefined)
    const HEXES = $derived(
        board.map.hexes.map((hex) => ({
            hexId: hex.id,
            points: hexPoints(hex.id),
            center: hexCenter(hex.id),
            paint: hexPaint(hex.id),
            // R-8.2: the Alps carry a mountain's peak too.
            mountain: hex.terrain === 'mountain' || hex.terrain === 'alps',
            alps: hex.terrain === 'alps'
        }))
    )
    // Plains first, on their grid; mountains and cities over them, so their pale edges show whole.
    const PLAINS = $derived(HEXES.filter((hex) => hex.paint.edge === 'var(--rtr-hex-edge)'))
    const PATCHES = $derived(HEXES.filter((hex) => hex.paint.edge !== 'var(--rtr-hex-edge)'))
    const MOUNTAINS = $derived(HEXES.filter((hex) => hex.mountain))
    // R-8.2: the Alps' hatch over their mountain look, their edges drawn again over it, so a hex
    // no track enters never reads as an ordinary mountain; a buffer stop in each long-distance hex
    // and city (Perth, Brisbane), where a placement ends the turn.
    const ALPS = $derived(HEXES.filter((hex) => hex.alps))
    const ALPS_HATCH_PATH = $derived(alpsHatchPath(board))
    const BUFFER_STOPS = $derived(bufferStopSpots(board))
    // R-8.4: the ring of entry hexes round Paris, its outside edged in navy.
    const ENTRY_RING_PATH = $derived(
        entryRingSides(board)
            .map(({ from, to }) => `M${pointText(from)}L${pointText(to)}`)
            .join('')
    )
    // BOARD_LOOK.cityCentre 'cream-inset': every city's middle in the plains' cream, its grey a rim,
    // in each of its cells.
    const CITY_CENTRES = $derived(
        BOARD_LOOK.cityCentre === 'cream-inset'
            ? board.map.hexes
                  .filter((hex) => hex.terrain === 'city')
                  .flatMap((hex) =>
                      insetCellPoints(hex.id, CITY_CENTRE_INSET).map((points, cell) => ({
                          key: `${hex.id}:${cell}`,
                          hexId: hex.id,
                          points
                      }))
                  )
            : []
    )

    // Art plan, Board: a 45° hatch on the sea, and a navy frame just inside the board's edge. The
    // hatch is one path of lines 7 apart: a pattern fill of the same lines doubled the board's
    // repaint time in WebKit (docs/phone-rendering.md), the path costs nothing measurable.
    const HATCH = { size: 7, width: 1.5 }
    // The sea is a rounded card, so nothing pokes past its corners; the frame (BOARD_LOOK.mapFrame)
    // is a line just inside its edge, its outside on the sea's.
    const SEA_RADIUS = 16
    const FRAMES = {
        navy: { width: 8, stroke: 'var(--rtr-frame)' },
        'navy-thin': { width: 3, stroke: 'var(--rtr-frame)' },
        'sea-line': { width: 3, stroke: 'var(--rtr-sea-edge)' },
        none: undefined
    } as const
    const FRAME = FRAMES[BOARD_LOOK.mapFrame]
    // One per board drawn, so a second board (full screen) never clips by the first's id.
    const uid = $props.id()
    const SEA_CLIP_ID = `rtr-sea-clip-${uid}`
    const STEP = HATCH.size * Math.SQRT2
    const { x, y, width, height } = $derived(board.extents)
    const HATCH_PATH = $derived(
        Array.from({ length: Math.ceil((width + height) / STEP) }, (_, index) => {
            const start = x + index * STEP
            return `M${start.toFixed(1)} ${y}l${-height} ${height}`
        }).join('')
    )
    // A mountain's mark: a small peak near the top of the hex (the frame's peakRise).
    const PEAK_RISE = $derived(board.hexFrame.peakRise)

    const classicPaint = (hex: GroundHex): HexPaint => hex.paint
    const patchEdge = (hex: GroundHex): Edge => ({
        stroke: hex.paint.edge,
        width: hex.paint.edgeWidth,
        opacity: 1
    })
    const veilEdge = (): Edge => ATLAS.veil.edge
    // While the map's ground loads, each plain and mountain is drawn in the plains' cream on the
    // atlas grid, so the board is never without its hexes; it takes its terrain once the ground lands.
    const loadingPaint = (hex: GroundHex): HexPaint =>
        takesTerrain(hex.hexId) ? atlasPaint(hex.hexId, 'var(--rtr-plain)') : hex.paint
</script>

{#snippet land(paintOf: (hex: GroundHex) => HexPaint)}
    {#each PLAINS as hex (hex.hexId)}
        {@const paint = paintOf(hex)}
        <polygon
            points={hex.points}
            fill={paint.fill}
            stroke={paint.edge}
            stroke-width={paint.edgeWidth}
            data-land-hex={hex.hexId}
        ></polygon>
    {/each}
    {#each PATCHES as hex (hex.hexId)}
        {@const paint = paintOf(hex)}
        <polygon
            points={hex.points}
            fill={paint.fill}
            stroke={paint.edge}
            stroke-width={paint.edgeWidth}
            stroke-linejoin="round"
            data-land-hex={hex.hexId}
        ></polygon>
    {/each}
    {#each CITY_CENTRES as city (city.key)}
        <polygon points={city.points} fill="var(--rtr-plain)" data-city-centre={city.hexId}
        ></polygon>
    {/each}
{/snippet}

{#snippet marks(alpsEdge: (hex: GroundHex) => Edge, hachure: string)}
    {#if hachure}
        <path
            d={hachure}
            fill="none"
            stroke="var(--rtr-hill-ink)"
            stroke-width={ATLAS.hachureWidth}
            stroke-linecap="round"
            data-hachure
        ></path>
    {/if}
    {#if ALPS_HATCH_PATH}
        <path
            d={ALPS_HATCH_PATH}
            fill="none"
            stroke="var(--rtr-alps-hatch)"
            stroke-width={ALPS_HATCH.width}
            data-alps-hatch
        ></path>
        {#each ALPS as hex (hex.hexId)}
            {@const edge = alpsEdge(hex)}
            <polygon
                points={hex.points}
                fill="none"
                stroke={edge.stroke}
                stroke-opacity={edge.opacity}
                stroke-width={edge.width}
                stroke-linejoin="round"
            ></polygon>
        {/each}
    {/if}
    {#each MOUNTAINS as hex (hex.hexId)}
        <path
            d={MOUNTAIN_PEAK.path}
            transform="translate({hex.center.x} {hex.center.y -
                PEAK_RISE}) scale({MOUNTAIN_PEAK.scale})"
            fill="var(--rtr-mountain-ink)"
            aria-hidden="true"
        ></path>
    {/each}
    {#each BUFFER_STOPS as stop (stop.hexId)}
        <g transform="translate({stop.x} {stop.y})" data-buffer-stop={stop.hexId}>
            <path
                d={BUFFER_STOP.rails}
                fill="none"
                stroke="var(--rtr-ink)"
                stroke-width={BUFFER_STOP.railWidth}
                stroke-linecap="round"
            ></path>
            <path
                d={BUFFER_STOP.ties}
                fill="none"
                stroke="var(--rtr-ink)"
                stroke-width={BUFFER_STOP.tieWidth}
                stroke-linecap="round"
            ></path>
            <rect
                x={BUFFER_STOP.bar.x}
                y={BUFFER_STOP.bar.y}
                width={BUFFER_STOP.bar.width}
                height={BUFFER_STOP.bar.height}
                rx={BUFFER_STOP.bar.rx}
                fill="var(--rtr-impassable)"
                stroke="var(--rtr-ink)"
                stroke-width={BUFFER_STOP.barEdgeWidth}
            ></rect>
        </g>
    {/each}
    {#if ENTRY_RING_PATH}
        <path
            d={ENTRY_RING_PATH}
            fill="none"
            stroke="var(--rtr-pill)"
            stroke-width={ENTRY_RING.width}
            stroke-linecap="round"
            data-entry-ring
        ></path>
    {/if}
{/snippet}

<!-- Art plan, The terrain atlas: the water and its lining, the coast's dark line and the land's
     border under the hexes; each plain and mountain the colour of the real terrain at its place, a
     mountain veiled and hachured. Until the map's ground has loaded (`ground` undefined), the
     land's border, the hexes in the plains' cream, their veils and their marks are drawn at once,
     so the board never shows without its hexes; a failed load (a dropped connection) keeps them,
     and the next choice of atlas loads the ground again. -->
{#snippet atlasLand(ground: GroundData | undefined)}
    {#if ground}
        <path d={ground.water} fill="var(--rtr-water)" fill-rule="evenodd" data-water></path>
        {#each ground.lining as lining, ring (ring)}
            <path
                d={lining}
                fill="none"
                stroke="var(--rtr-lining)"
                stroke-width={ATLAS.lining[ring].width}
                stroke-opacity={ATLAS.lining[ring].opacity}
                data-lining={ring}
            ></path>
        {/each}
        <path
            d={ground.shoreline}
            fill="none"
            stroke="var(--rtr-land-border)"
            stroke-width={ATLAS.shorelineWidth}
            data-shoreline
        ></path>
    {/if}
    <path
        d={board.landPath}
        fill="none"
        stroke="var(--rtr-land-border)"
        stroke-width={ATLAS.landBorderWidth}
        stroke-linejoin="round"
        data-land-border
    ></path>
    {@render land((hex) =>
        ground ? atlasPaint(hex.hexId, ground.terrain[hex.hexId]) : loadingPaint(hex)
    )}
    {#each MOUNTAINS as hex (hex.hexId)}
        <polygon
            points={hex.points}
            fill="var(--rtr-mountain-veil)"
            fill-opacity={ATLAS.veil.opacity}
            stroke={ATLAS.veil.edge.stroke}
            stroke-opacity={ATLAS.veil.edge.opacity}
            stroke-width={ATLAS.veil.edge.width}
            stroke-linejoin="round"
            data-mountain-veil
        ></polygon>
    {/each}
    {@render marks(veilEdge, ground?.hachure ?? '')}
    {#if ground}
        <!-- Contract, Map: the seas' and neighbours' names, seen and never read out, below the
             scrim so a pick dims them with the land. -->
        <g class="atlas-names" aria-hidden="true" pointer-events="none">
            {#each ground.names as name, index (index)}
                {@const text = atlasNameText(name)}
                <text
                    class="rtr-serif"
                    x={name.x}
                    y={text.y}
                    font-size={name.size}
                    font-style={text.fontStyle}
                    letter-spacing={text.letterSpacing}
                    text-anchor="middle"
                    fill={text.fill}
                    transform={text.transform}
                    data-atlas-name={name.kind}>{name.text}</text
                >
            {/each}
        </g>
    {/if}
{/snippet}

<g class="ground" data-board-look={gameSession.boardLook}>
    {#if atlas}
        <rect {x} {y} {width} {height} rx={SEA_RADIUS} fill="var(--rtr-parchment)" data-parchment
        ></rect>
        {#await atlasGround}
            {@render atlasLand(undefined)}
        {:then ground}
            {@render atlasLand(ground)}
        {:catch}
            {@render atlasLand(undefined)}
        {/await}
        <rect
            x={x + ATLAS.frame.width / 2}
            y={y + ATLAS.frame.width / 2}
            width={width - ATLAS.frame.width}
            height={height - ATLAS.frame.width}
            rx={SEA_RADIUS - ATLAS.frame.width / 2}
            fill="none"
            stroke="var(--rtr-atlas-frame)"
            stroke-width={ATLAS.frame.width}
            data-atlas-frame
        ></rect>
        <rect
            x={x + ATLAS.frame.neatInset}
            y={y + ATLAS.frame.neatInset}
            width={width - 2 * ATLAS.frame.neatInset}
            height={height - 2 * ATLAS.frame.neatInset}
            rx={SEA_RADIUS - ATLAS.frame.neatInset}
            fill="none"
            stroke="var(--rtr-land-border)"
            stroke-width={ATLAS.frame.neatWidth}
            data-neat-line
        ></rect>
    {:else}
        <defs>
            <clipPath id={SEA_CLIP_ID}>
                <rect {x} {y} {width} {height} rx={SEA_RADIUS}></rect>
            </clipPath>
        </defs>
        <rect {x} {y} {width} {height} rx={SEA_RADIUS} fill="var(--rtr-sea)" data-sea></rect>
        <path
            d={HATCH_PATH}
            fill="none"
            stroke="var(--rtr-sea-line)"
            stroke-width={HATCH.width}
            clip-path="url(#{SEA_CLIP_ID})"
            data-sea-hatch
        ></path>
        {@render land(classicPaint)}
        {@render marks(patchEdge, '')}
        {#if FRAME}
            <rect
                x={x + FRAME.width / 2}
                y={y + FRAME.width / 2}
                width={width - FRAME.width}
                height={height - FRAME.width}
                rx={SEA_RADIUS - FRAME.width / 2}
                fill="none"
                stroke={FRAME.stroke}
                stroke-width={FRAME.width}
                data-frame
            ></rect>
        {/if}
    {/if}
</g>

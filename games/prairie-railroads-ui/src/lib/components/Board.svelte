<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { boardLayout } from '$lib/utils/boardLayout.js'
    import { ground } from '$lib/utils/ground.js'
    import CityLayer from './board/CityLayer.svelte'
    import GridLayer from './board/GridLayer.svelte'
    import GroundLayer from './board/GroundLayer.svelte'
    import MapKey from './board/MapKey.svelte'
    import StartChipLayer from './board/StartChipLayer.svelte'
    import TrackLayer from './board/TrackLayer.svelte'
    import WesternBuildLayer from './board/WesternBuildLayer.svelte'

    const gameSession = getGameSession()

    const layout = $derived(boardLayout(gameSession.gameState.map))
    const drawnGround = $derived(ground(gameSession.gameState.map))
    // The player's own board look picks the ground; the frame and every layer above it are the
    // same in both.
    const look = $derived(gameSession.boardLook)

    // An atlas frame in slate green with a hairline neat line inside it, out at the edge of the
    // margin the ground runs into.
    const FRAME_WIDTH = 6
    const FRAME_RADIUS = 10
    const NEAT_LINE_INSET = 9
    const NEAT_LINE_WIDTH = 0.9
    const extent = $derived(drawnGround.extent)

    const uid = $props.id()
    const washId = `${uid}-wash`
    const seaId = `${uid}-sea`
</script>

<!-- One surface: every layer is a group of this one SVG. -->
<svg
    class="board"
    width={extent.width}
    height={extent.height}
    viewBox="{extent.x} {extent.y} {extent.width} {extent.height}"
    role="img"
    aria-label="Map"
>
    <GroundLayer
        {look}
        ground={drawnGround}
        landOutline={layout.landOutline}
        {washId}
        {seaId}
        radius={FRAME_RADIUS}
    />
    <GridLayer {layout} {look} />
    <WesternBuildLayer {layout} />
    <TrackLayer {layout} />
    <CityLayer {layout} />
    <StartChipLayer {layout} />
    <MapKey {layout} />
    <g class="frame">
        <rect
            x={extent.x + FRAME_WIDTH / 2}
            y={extent.y + FRAME_WIDTH / 2}
            width={extent.width - FRAME_WIDTH}
            height={extent.height - FRAME_WIDTH}
            rx={FRAME_RADIUS}
            fill="none"
            stroke="var(--pr-slate)"
            stroke-width={FRAME_WIDTH}
        ></rect>
        <rect
            x={extent.x + NEAT_LINE_INSET}
            y={extent.y + NEAT_LINE_INSET}
            width={extent.width - 2 * NEAT_LINE_INSET}
            height={extent.height - 2 * NEAT_LINE_INSET}
            rx={FRAME_RADIUS - 4}
            fill="none"
            stroke="var(--pr-ground-border)"
            stroke-width={NEAT_LINE_WIDTH}
        ></rect>
    </g>
</svg>

<style>
    .board {
        display: block;
        user-select: none;
    }

    .frame {
        pointer-events: none;
    }
</style>

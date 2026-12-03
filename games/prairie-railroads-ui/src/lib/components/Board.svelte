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

    // Preussische Ostbahn's printed-chart frame: a thick navy edge with rounded corners.
    const FRAME_WIDTH = 8
    const FRAME_RADIUS = 12

    const uid = $props.id()
    const washId = `${uid}-wash`
</script>

<!-- One surface: every layer is a group of this one SVG. -->
<svg
    class="board"
    width={layout.width}
    height={layout.height}
    viewBox="0 0 {layout.width} {layout.height}"
    role="img"
    aria-label="Map"
>
    <GroundLayer ground={drawnGround} {washId} radius={FRAME_RADIUS} />
    <GridLayer {layout} />
    <WesternBuildLayer {layout} />
    <TrackLayer {layout} />
    <CityLayer {layout} />
    <StartChipLayer {layout} />
    <MapKey {layout} />
    <rect
        class="frame"
        x={FRAME_WIDTH / 2}
        y={FRAME_WIDTH / 2}
        width={layout.width - FRAME_WIDTH}
        height={layout.height - FRAME_WIDTH}
        rx={FRAME_RADIUS}
        fill="none"
        stroke="var(--pr-frame)"
        stroke-width={FRAME_WIDTH}
    ></rect>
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

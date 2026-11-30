<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { boardLayout } from '$lib/utils/boardLayout.js'
    import CityLayer from './board/CityLayer.svelte'
    import GridLayer from './board/GridLayer.svelte'
    import MapKey from './board/MapKey.svelte'
    import StartChipLayer from './board/StartChipLayer.svelte'
    import TrackLayer from './board/TrackLayer.svelte'
    import WesternBuildLayer from './board/WesternBuildLayer.svelte'

    const gameSession = getGameSession()

    const layout = $derived(boardLayout(gameSession.gameState.map))

    // Preussische Ostbahn's printed-chart frame: a thick navy edge with rounded corners round a
    // hatched sea.
    const FRAME_WIDTH = 8
    const FRAME_RADIUS = 12
    const HATCH = 7

    const uid = $props.id()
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
    <defs>
        <pattern
            id="{uid}-sea"
            width={HATCH}
            height={HATCH}
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
        >
            <rect width={HATCH} height={HATCH} fill="var(--pr-sea)"></rect>
            <line x1="0" y1="0" x2="0" y2={HATCH} stroke="var(--pr-sea-hatch)" stroke-width="1.5"
            ></line>
        </pattern>
        <clipPath id="{uid}-edge">
            <rect width={layout.width} height={layout.height} rx={FRAME_RADIUS}></rect>
        </clipPath>
    </defs>
    <g clip-path="url(#{uid}-edge)">
        <rect width={layout.width} height={layout.height} fill="url(#{uid}-sea)"></rect>
        <path
            d={layout.landOutline}
            fill="var(--pr-land)"
            stroke="var(--pr-land-edge)"
            stroke-width="1.6"
        ></path>
        <GridLayer {layout} />
        <WesternBuildLayer {layout} />
        <TrackLayer {layout} />
        <CityLayer {layout} />
        <StartChipLayer {layout} />
        <MapKey {layout} />
    </g>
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

<script lang="ts">
    import { BOARD_HEIGHT, BOARD_WIDTH } from '$lib/utils/boardGeometry.js'
    import { SEA_HATCH, seaHatchPath } from '$lib/utils/mapGround.js'

    // The ground under the map: a rounded card of sea hatched by one path, and a frame just inside
    // its edge.
    const RADIUS = 16
    const FRAME_WIDTH = 3
    // One per board drawn, so a second board (full screen) never clips by the first's id.
    const uid = $props.id()
    const clipId = `wc-sea-clip-${uid}`
    const hatch = seaHatchPath(BOARD_WIDTH, BOARD_HEIGHT)
</script>

<g class="ground">
    <defs>
        <clipPath id={clipId}>
            <rect width={BOARD_WIDTH} height={BOARD_HEIGHT} rx={RADIUS}></rect>
        </clipPath>
    </defs>
    <rect width={BOARD_WIDTH} height={BOARD_HEIGHT} rx={RADIUS} fill="var(--wc-sea)"></rect>
    <path
        d={hatch}
        fill="none"
        stroke="var(--wc-sea-hatch)"
        stroke-width={SEA_HATCH.width}
        clip-path="url(#{clipId})"
    ></path>
    <rect
        x={FRAME_WIDTH / 2}
        y={FRAME_WIDTH / 2}
        width={BOARD_WIDTH - FRAME_WIDTH}
        height={BOARD_HEIGHT - FRAME_WIDTH}
        rx={RADIUS}
        fill="none"
        stroke="var(--wc-frame)"
        stroke-width={FRAME_WIDTH}
    ></rect>
</g>

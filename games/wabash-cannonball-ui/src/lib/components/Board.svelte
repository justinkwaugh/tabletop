<script lang="ts">
    import { BOARD_HEIGHT, BOARD_WIDTH } from '$lib/utils/boardGeometry.js'
    import type { BoardRect } from '$lib/utils/pickFocus.js'
    import GroundLayer from './board/GroundLayer.svelte'
    import MapKey from './board/MapKey.svelte'
    import MapLayer from './board/MapLayer.svelte'
    import TargetLayer from './board/TargetLayer.svelte'
    import TrackLayer from './board/TrackLayer.svelte'

    // `reach` is as far as the frame can show, where the ground stops.
    let { reach = undefined }: { reach?: BoardRect } = $props()
</script>

<!-- One surface: every layer is a group of this one SVG. The ground paints past its view box into
     the frame's margins, as far as the frame can reach. -->
<svg
    class="board"
    width={BOARD_WIDTH}
    height={BOARD_HEIGHT}
    viewBox="0 0 {BOARD_WIDTH} {BOARD_HEIGHT}"
    role="group"
    aria-label="Map"
>
    <GroundLayer {reach} />
    <MapLayer />
    <MapKey />
    <TrackLayer />
    <TargetLayer />
</svg>

<style>
    .board {
        display: block;
        overflow: visible;
        user-select: none;
        -webkit-touch-callout: none;
    }
</style>

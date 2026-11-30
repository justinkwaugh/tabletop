<script lang="ts">
    import { BOARD_HEIGHT, BOARD_WIDTH } from '$lib/utils/boardGeometry.js'
    import GroundLayer from './board/GroundLayer.svelte'
    import MapKey from './board/MapKey.svelte'
    import MapLayer from './board/MapLayer.svelte'
    import TargetLayer from './board/TargetLayer.svelte'
    import TrackLayer from './board/TrackLayer.svelte'
</script>

<!-- One surface: every layer is a group of this one SVG. -->
<svg
    class="board"
    width={BOARD_WIDTH}
    height={BOARD_HEIGHT}
    viewBox="0 0 {BOARD_WIDTH} {BOARD_HEIGHT}"
    role="group"
    aria-label="Map"
>
    <GroundLayer />
    <MapLayer />
    <MapKey />
    <TrackLayer />
    <TargetLayer />
</svg>

<style>
    .board {
        display: block;
        user-select: none;
    }
</style>

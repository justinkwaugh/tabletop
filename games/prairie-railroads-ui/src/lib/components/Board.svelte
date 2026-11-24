<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { boardLayout } from '$lib/utils/boardLayout.js'
    import CityLayer from './board/CityLayer.svelte'
    import GridLayer from './board/GridLayer.svelte'
    import MapKey from './board/MapKey.svelte'
    import TrackLayer from './board/TrackLayer.svelte'
    import WesternBuildLayer from './board/WesternBuildLayer.svelte'

    const gameSession = getGameSession()

    const layout = $derived(boardLayout(gameSession.gameState.map))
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
    <rect width={layout.width} height={layout.height} fill="var(--pr-paper)"></rect>
    <GridLayer {layout} />
    <WesternBuildLayer {layout} />
    <TrackLayer {layout} />
    <CityLayer {layout} />
    <MapKey {layout} />
</svg>

<style>
    .board {
        display: block;
        user-select: none;
    }
</style>

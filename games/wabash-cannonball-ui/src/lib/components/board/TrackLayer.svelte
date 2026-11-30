<script lang="ts">
    import { MAP_HEXES } from '@tabletop/wabash-cannonball'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { hexCenter } from '$lib/utils/boardGeometry.js'
    import { hexLayout } from '$lib/utils/hexLayout.js'
    import { hexCubes } from '$lib/utils/mapLabels.js'
    import Cube from './Cube.svelte'

    const gameSession = getGameSession()

    // The railroad cubes in each hex, under its value row, beneath the target rings.
    const pieces = $derived(
        MAP_HEXES.map((hex) => {
            const railroadIds = hexCubes(gameSession.gameState, hex)
            return {
                hex,
                center: hexCenter(hex),
                railroadIds,
                boxes: hexLayout(hex, railroadIds.length).cubes
            }
        }).filter((piece) => piece.railroadIds.length > 0)
    )
</script>

<g class="track-layer">
    {#each pieces as piece (piece.hex.id)}
        {#each piece.railroadIds as railroadId, index (railroadId)}
            <Cube center={piece.center} box={piece.boxes[index]} {railroadId} />
        {/each}
    {/each}
</g>

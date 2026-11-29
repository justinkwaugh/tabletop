<script lang="ts">
    import { MAP_HEXES, isDeveloped, occupants } from '@tabletop/wabash-cannonball'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { hexCenter } from '$lib/utils/boardGeometry.js'
    import { cubeLayout, developmentDot } from '$lib/utils/cubeLayout.js'
    import Cube from './Cube.svelte'

    const gameSession = getGameSession()

    // The railroads in each hex and its development cube, beneath the target rings.
    const pieces = $derived(
        MAP_HEXES.map((hex) => {
            const railroadIds = occupants(gameSession.gameState, hex.id)
            return {
                hex,
                center: hexCenter(hex),
                railroadIds,
                boxes: cubeLayout(hex.kind, railroadIds.length),
                developed: isDeveloped(gameSession.gameState, hex.id)
            }
        }).filter((piece) => piece.railroadIds.length > 0 || piece.developed)
    )
</script>

<g class="track-layer">
    {#each pieces as piece (piece.hex.id)}
        {#each piece.railroadIds as railroadId, index (railroadId)}
            <Cube center={piece.center} box={piece.boxes[index]} {railroadId} />
        {/each}
        {#if piece.developed}
            {@const dot = developmentDot(piece.hex.kind)}
            <circle
                class="development"
                cx={piece.center.x + dot.x}
                cy={piece.center.y + dot.y}
                r={dot.radius}
                fill="var(--wc-development)"
                stroke="var(--wc-panel)"
                stroke-width="1.4"
            ></circle>
        {/if}
    {/each}
</g>

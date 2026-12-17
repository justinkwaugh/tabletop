<script lang="ts">
    import { HEX_IDS, hex, wetCanals, type UrGameState } from '@tabletop/ur-1830-bc'
    import { pieceCentre } from '$lib/utils/hexGeometry.js'
    import { CANAL_WIDTH, canalLines } from '$lib/utils/mapLayout.js'
    import CityMark from './CityMark.svelte'

    // What is built into the land, under the rivers: the cities, then the canals, which run in
    // under a river's ribbon where they meet it.
    let { gameState, canalInk }: { gameState: UrGameState; canalInk: string } = $props()

    // A canal water can run along with the waterworks built is water; a dry one is dug earth.
    const DITCH = '#7d5f40'

    const wet = $derived(wetCanals(gameState))
    const canals = $derived(
        canalLines(gameState.canals).map((line) => ({ ...line, wet: wet.has(line.id) }))
    )
</script>

{#each HEX_IDS.filter((hexId) => hex(hexId).city) as hexId (hexId)}
    {@const centre = pieceCentre(hexId)}
    <CityMark x={centre.x} y={centre.y} terrain={hex(hexId).terrain} />
{/each}

<!-- Canals: the board's own, and the sticks the crews have laid; blue where water can run -->
<g stroke-linecap="round">
    {#each canals as canal (canal.id)}
        <line
            x1={canal.a.x}
            y1={canal.a.y}
            x2={canal.b.x}
            y2={canal.b.y}
            stroke={canal.wet ? canalInk : DITCH}
            stroke-width={CANAL_WIDTH}
        ></line>
    {/each}
</g>

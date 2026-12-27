<script lang="ts">
    import { wetCanals, type CanalId, type UrGameState } from '@tabletop/ur-1830-bc'
    import { CANAL_WIDTH, canalLines } from '$lib/utils/mapLayout.js'

    // The canals a step of the history dug, drawn again over the map with a pale casing so they
    // stand out from the canals round them: water blue where water can run, earth where dry.
    let {
        gameState,
        canals,
        canalInk
    }: { gameState: UrGameState; canals: readonly CanalId[]; canalInk: string } = $props()

    const DITCH = '#7d5f40'
    const CASING = '#fbf4e6'
    const EDGE = '#2b1d12'

    const wet = $derived(wetCanals(gameState))
    const lines = $derived(canalLines(canals).filter((line) => canals.includes(line.id)))
</script>

<g stroke-linecap="round" pointer-events="none">
    {#each lines as line (line.id)}
        <line
            x1={line.a.x}
            y1={line.a.y}
            x2={line.b.x}
            y2={line.b.y}
            stroke={EDGE}
            stroke-width={CANAL_WIDTH + 14}
        ></line>
        <line
            x1={line.a.x}
            y1={line.a.y}
            x2={line.b.x}
            y2={line.b.y}
            stroke={CASING}
            stroke-width={CANAL_WIDTH + 10}
        ></line>
        <line
            x1={line.a.x}
            y1={line.a.y}
            x2={line.b.x}
            y2={line.b.y}
            stroke={wet.has(line.id) ? canalInk : DITCH}
            stroke-width={CANAL_WIDTH}
        ></line>
    {/each}
</g>

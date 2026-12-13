<script lang="ts">
    import type { HydratedZimbabweGameState } from '@tabletop/great-zimbabwe'
    import { squareCentre } from '$lib/utils/geometry.js'
    import { SKRANJI_SHIFT } from '$lib/utils/palette.js'

    // `twice`: the viewer may use a resource twice, so each use is one stroke of the cross.
    let { state: gameState, twice }: { state: HydratedZimbabweGameState; twice: boolean } = $props()

    const used = $derived(
        Object.entries(gameState.used).map(([cell, count]) => {
            const centre = squareCentre(cell)
            const stroke = `M${centre.x - 26} ${centre.y - 26}l52 52`
            return {
                cell,
                centre,
                d: twice && count === 1 ? stroke : `${stroke}m0 -52l-52 52`,
                times: twice || count < 2 ? undefined : count
            }
        })
    )
</script>

{#each used as mark (mark.cell)}
    <g>
        <path d={mark.d} class="casing"></path>
        <path d={mark.d}></path>
        {#if mark.times !== undefined}
            <text x={mark.centre.x + 30} y={mark.centre.y - 22 + 20 * SKRANJI_SHIFT} font-size="20"
                >×{mark.times}</text
            >
        {/if}
    </g>
{/each}

<style>
    path {
        fill: none;
        stroke: var(--gz-bone);
        stroke-width: 7;
        stroke-linecap: round;
    }
    path.casing {
        stroke: #17110e;
        stroke-width: 13;
    }
    text {
        font-family: var(--gz-display);
        font-weight: 700;
        text-anchor: middle;
        pointer-events: none;
        fill: var(--gz-bone);
        stroke: #17110e;
        stroke-width: 4;
        paint-order: stroke;
    }
</style>

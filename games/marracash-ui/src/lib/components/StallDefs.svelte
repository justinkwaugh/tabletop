<script lang="ts">
    import { MarketColor } from '@tabletop/marracash'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { stallFabricId, StallFabrics } from '$lib/utils/stallFabrics.js'

    const gameSession = getGameSession()

    const Cream = '#f3e6c8'
</script>

{#each Object.values(MarketColor) as color (color)}
    {@const fabric = StallFabrics[color]}
    {@const inks = { ...gameSession.marketPalettes[color].awning, cream: Cream }}
    {#each [false, true] as vertical (vertical)}
        <pattern
            id={stallFabricId(color, vertical)}
            width={fabric.repeat}
            height={fabric.repeat}
            patternUnits="userSpaceOnUse"
            patternTransform={vertical ? 'rotate(90)' : undefined}
        >
            <rect width={fabric.repeat} height={fabric.repeat} fill={inks.base}></rect>
            {#each fabric.marks as mark (mark)}
                <path
                    d={mark.path}
                    fill={mark.strokeWidth ? 'none' : inks[mark.ink]}
                    stroke={mark.strokeWidth ? inks[mark.ink] : undefined}
                    stroke-width={mark.strokeWidth}
                    opacity={mark.opacity}
                ></path>
            {/each}
        </pattern>
    {/each}
{/each}

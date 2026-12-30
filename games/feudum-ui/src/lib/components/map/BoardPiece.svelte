<script lang="ts">
    import type { Point } from '@tabletop/common'
    import type { Snippet } from 'svelte'
    import { pieceTurn } from '$lib/components/guilds/pieceTurn.js'
    import { getMapCopy } from './mapCopy.js'

    let {
        at,
        piece,
        space,
        children
    }: { at: Point; piece: string; space?: string; children: Snippet } = $props()

    const turn = pieceTurn()
    const copied = getMapCopy() !== undefined
</script>

<g
    transform="translate({at.x} {at.y})"
    data-world={copied ? undefined : piece}
    data-space={copied ? undefined : space}
    data-copied={copied ? piece : undefined}
>
    <g data-motion={copied ? undefined : piece}>
        {#if turn() === 0}
            {@render children()}
        {:else}
            <g transform="rotate({turn()})">
                {@render children()}
            </g>
        {/if}
    </g>
</g>

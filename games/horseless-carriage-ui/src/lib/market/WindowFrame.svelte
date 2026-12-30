<script lang="ts">
    import type { Rect } from '@tabletop/horseless-carriage'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import BrandPiece from '$lib/pieces/BrandPiece.svelte'
    import { nicheBox } from './marketShape.js'

    // The window of a dealership, laid over the niches it can see.
    let {
        rect,
        playerId,
        fresh = false
    }: {
        rect: Rect
        playerId: string
        fresh?: boolean
    } = $props()
    const session = getGameSession()
    const box = $derived(nicheBox(rect, 1))
</script>

<g class="window" class:fresh>
    {#if fresh}
        <rect class="rim" x={box.x} y={box.y} width={box.width} height={box.height}></rect>
    {/if}
    <rect class="edge" x={box.x} y={box.y} width={box.width} height={box.height}></rect>
    <rect
        class="pane"
        x={box.x}
        y={box.y}
        width={box.width}
        height={box.height}
        stroke={session.colorOf(playerId)}
    ></rect>
    <circle cx={box.x + 3} cy={box.y + 3} r="15"></circle>
    <BrandPiece {playerId} size={21} x={box.x + 3} y={box.y + 3} />
</g>

<style>
    .window {
        pointer-events: none;
    }

    .rim,
    .edge,
    .pane {
        fill: none;
        stroke-width: 6;
    }

    .edge {
        stroke: var(--hc-ink);
        stroke-width: 11;
    }

    /* Stands out from a wall of its own color while it is chosen. */
    .rim {
        stroke: var(--hc-ink);
        stroke-width: 19;
    }

    .fresh .edge {
        stroke: var(--hc-cream);
        stroke-width: 14;
    }

    .fresh .pane {
        stroke-width: 8;
    }

    circle {
        fill: var(--hc-cream);
        stroke: var(--hc-ink);
        stroke-width: 2.5;
    }
</style>

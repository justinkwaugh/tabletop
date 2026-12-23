<script lang="ts">
    import { BirdColor, pointKey } from '@tabletop/volo'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import type { MarkedBird } from '$lib/board/lastMove.js'
    import { closedPath, loopAround, ringPoints } from '$lib/board/pieceOutline.js'

    // The marks give way while a step moves birds, whose own motion shows the move. A new move
    // draws them afresh; showing the same one again (a Pass, a reload, a turn of the board) leaves
    // them be.
    let { layer, hidden }: { layer: 'board' | 'feet'; hidden: boolean } = $props()

    const session = getGameSession()
    const view = $derived(session.view)
    const move = $derived(hidden ? undefined : session.lastMove)
    const moveId = $derived(session.lastEntry?.id)
    const ARRIVED_GAP = 3.5

    const tone = (color: BirdColor) => (color === BirdColor.Yellow ? 'yellow' : 'blue')

    function outline(bird: MarkedBird): string {
        return closedPath(ringPoints(0, view.facing(bird.heading), view.tilt))
    }

    const arrivedLoop = $derived(
        move === undefined || move.arrived.length === 0
            ? undefined
            : loopAround(move.arrived, view, ARRIVED_GAP)
    )
    const leftLoop = $derived(
        move === undefined || move.left.length === 0 ? undefined : loopAround(move.left, view, 0)
    )
</script>

{#if move}
    {#key moveId}
        {#if layer === 'board'}
            {#if arrivedLoop}
                <path d={arrivedLoop} class="last-move landed-fill {tone(move.color)}"></path>
            {/if}
            {#if leftLoop}
                <path d={leftLoop} class="last-move was-here {tone(move.color)}"></path>
            {/if}
            {#each move.cleared as { color, bird } (pointKey(bird.coords))}
                {@const center = view.center(bird.coords)}
                <g class="last-move {tone(color)}" transform="translate({center.x} {center.y})">
                    <path d={outline(bird)} class="was-here"></path>
                </g>
            {/each}
        {:else if arrivedLoop}
            <g class="last-move {tone(move.color)}">
                <path d={arrivedLoop} class="ring-under"></path>
                <path d={arrivedLoop} class="ring-over"></path>
            </g>
        {/if}
    {/key}
{/if}

<style>
    .last-move {
        pointer-events: none;
    }

    .yellow {
        --recent: var(--volo-recent-yellow);
        --recent-light: var(--volo-recent-yellow-light);
    }

    .blue {
        --recent: var(--volo-recent-blue);
        --recent-light: var(--volo-recent-blue-light);
    }

    /* The light tone: the deep one mixes with the board's blue band into khaki. */
    .landed-fill {
        fill: var(--recent-light);
        fill-opacity: 0.5;
    }

    /* Where a bird stood: its outline, dashed, in its own colour. */
    .was-here {
        fill: var(--recent);
        fill-opacity: 0.1;
        stroke: var(--recent);
        stroke-width: 2.2;
        stroke-dasharray: 5 3.5;
        stroke-linejoin: round;
    }

    /* A white band under the mover's colour, so the loop reads across the board's lines and
       apart from the cyan choice rings, which lie on a dark band. */
    .ring-under,
    .ring-over {
        fill: none;
        stroke-linejoin: round;
    }

    .ring-under {
        stroke: #ffffff;
        stroke-width: 5.4;
    }

    .ring-over {
        stroke: var(--recent);
        stroke-width: 2.8;
    }
</style>

<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import ActionPanel from './ActionPanel.svelte'
    import { edgesFacing } from './edgesFacing.js'
    import HexPattern from './HexPattern.svelte'
    import { slantedCard } from './slantedCard.js'

    const session = getGameSession()

    // Slanted like the board and the player cards, the colour to play (the winner's at the end)
    // in its faint hex pattern, grey in black and white, and piped along its edges.
    const PIPE = 5
    const PATTERN = { strength: 0.09, spacing: 14 }
    let width = $state(0)
    let height = $state(0)
    const card = $derived(
        width > 0 && height > 0 ? slantedCard(width, height, PIPE / 2 + 1) : undefined
    )
    const mover = $derived.by(() => {
        const state = session.gameState
        const id = state.result
            ? state.winningPlayerIds[0]
            : state.turnManager.currentTurn()?.playerId
        return id ? session.colorOf(id) : undefined
    })
    const moverEdges = $derived(mover ? edgesFacing(mover, session.upright) : [])
</script>

<div class="action-card" bind:clientWidth={width} bind:clientHeight={height}>
    {#if card}
        <svg class="shape" {width} {height} aria-hidden="true">
            <path d={card.outline} class="face"></path>
            <HexPattern
                clip={card.outline}
                {width}
                {height}
                spacing={PATTERN.spacing}
                tone={session.blackWhite || !mover ? 'grey' : mover}
                strength={PATTERN.strength}
            />
            <path d={card.outline} class="rim"></path>
            {#if mover}
                {#each card.edges as edge (edge.edge)}
                    {#if moverEdges.includes(edge.edge)}
                        <path d={edge.path} class="casing {mover}" stroke-width={PIPE + 2.4}></path>
                        <path d={edge.path} class="pipe {mover}" stroke-width={PIPE}></path>
                    {/if}
                {/each}
            {/if}
        </svg>
    {/if}
    <div class="inner" style:padding-inline="{(card?.slant ?? 0) + 6}px">
        <ActionPanel />
    </div>
</div>

<style>
    .action-card {
        position: relative;
        margin: 0 8px;
    }

    .shape {
        position: absolute;
        inset: 0;
        overflow: visible;
        filter: drop-shadow(0 2px 4px rgb(40 36 28 / 0.2));
    }

    .inner {
        position: relative;
    }

    .inner :global(.panel) {
        font-weight: 500;
    }

    .face {
        fill: var(--hex-panel);
    }

    .rim {
        fill: none;
        stroke: var(--hex-groove);
        stroke-width: 1.2;
        stroke-linejoin: round;
    }

    .pipe,
    .casing {
        fill: none;
        stroke-linecap: round;
    }

    .pipe.red {
        stroke: var(--hex-red);
    }

    .pipe.blue {
        stroke: var(--hex-blue);
    }

    .casing {
        stroke: transparent;
    }

    .casing.blue {
        stroke: var(--hex-blue-outline);
    }
</style>

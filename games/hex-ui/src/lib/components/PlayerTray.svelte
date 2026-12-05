<script lang="ts">
    import type { HydratedHexPlayerState } from '@tabletop/hex'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { edgesFacing } from './edgesFacing.js'
    import HexPattern from './HexPattern.svelte'
    import { slantedCard } from './slantedCard.js'

    let { playerState }: { playerState: HydratedHexPlayerState } = $props()

    const session = getGameSession()

    const isActive = $derived(session.gameState.activePlayerIds.includes(playerState.playerId))
    const isWinner = $derived(
        session.gameState.result !== undefined &&
            session.gameState.winningPlayerIds.includes(playerState.playerId)
    )
    const color = $derived(session.colorOf(playerState.playerId))
    const ownEdges = $derived(edgesFacing(color, session.upright))

    // The card is the board seen across, the player's two edges piped in their colour.
    const HEIGHT = 54
    const PIPE = 7
    // Clear round the card, so its pipes stay inside its box.
    const MARGIN = PIPE / 2 + 1
    let width = $state(0)
    const card = $derived(width > 0 ? slantedCard(width, HEIGHT, MARGIN) : undefined)
    // The name stays clear of the slanted ends only where its line (17px at 1.2) reaches, half
    // its height either side of the middle.
    const NAME_REACH = 10.2
    const clearance = $derived(
        card ? MARGIN + card.slant * (0.5 + NAME_REACH / (HEIGHT - 2 * MARGIN)) + 4 : 0
    )

    // A hex pattern, stronger on the card whose turn it is and on the winner's: in the side's
    // own colour, grey in black and white, where white lines would not show.
    const PATTERN = { waiting: 0.1, marked: 0.5, spacing: 13 }
    const marked = $derived(isActive || isWinner)
    const spoken = $derived(
        `${session.colorName(color)}${isWinner ? ', winner' : isActive ? ', playing' : ''}`
    )
</script>

<div class="tray" bind:clientWidth={width} style:height="{HEIGHT}px">
    {#if card}
        <svg class="shape" {width} height={HEIGHT} aria-hidden="true">
            <path d={card.outline} class="face"></path>
            <HexPattern
                clip={card.outline}
                {width}
                height={HEIGHT}
                spacing={PATTERN.spacing}
                tone={session.blackWhite ? 'grey' : color}
                strength={marked ? PATTERN.marked : PATTERN.waiting}
            />
            <path d={card.outline} class="rim"></path>
            {#each card.edges as edge (edge.edge)}
                {#if ownEdges.includes(edge.edge)}
                    <path d={edge.path} class="casing {color}" stroke-width={PIPE + 2.4}></path>
                    <path d={edge.path} class="pipe {color}" stroke-width={PIPE}></path>
                {/if}
            {/each}
        </svg>
        <div class="content" style:padding-inline="{clearance}px">
            <span class="name truncate">{session.getPlayerName(playerState.playerId)}</span>
            <!-- The card shows its colour and turn only by its pipes and pattern; read them out. -->
            <span class="spoken sr-only">{spoken}</span>
        </div>
    {/if}
</div>

<style>
    .tray {
        position: relative;
        color: var(--hex-ink);
    }

    .shape {
        position: absolute;
        left: 0;
        top: 0;
        overflow: visible;
        filter: drop-shadow(0 2px 4px rgb(40 36 28 / 0.18));
    }

    .content {
        position: absolute;
        inset: 0;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        min-width: 0;
        line-height: 1.2;
    }

    .name {
        max-width: 100%;
        font-size: 17px;
        font-weight: 600;
    }

    .face {
        fill: var(--hex-panel);
    }

    .rim {
        fill: none;
        stroke: var(--hex-groove);
        stroke-width: 1.5;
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

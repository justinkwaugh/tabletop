<script lang="ts">
    import { Color } from '@tabletop/common'
    import type { HydratedKingsValleyPlayerState } from '@tabletop/kings-valley'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import PieceIcon from './PieceIcon.svelte'

    let { playerState }: { playerState: HydratedKingsValleyPlayerState } = $props()

    const session = getGameSession()

    const isActive = $derived(session.gameState.activePlayerIds.includes(playerState.playerId))
    const isWinner = $derived(
        session.gameState.result !== undefined &&
            session.gameState.winningPlayerIds.includes(playerState.playerId)
    )
    const side = $derived(session.sideOf(playerState.playerId))
    const board = $derived(session.gameState.board)
    // How far the king has to go: the steps to the valley.
    const steps = $derived(board.geometry.steps(board.kingOf(side).cell, board.geometry.valley))
    const moons = $derived(session.moonsOf(playerState.playerId))
    const hasMoons = $derived(playerState.moons !== undefined)
    const spoken = $derived(
        `${session.sideName(side)}${isWinner ? ', winner' : isActive ? ', playing' : ''}: king ${steps} ${steps === 1 ? 'step' : 'steps'} from the valley${hasMoons ? `, ${moons} moons` : ''}`
    )
</script>

<!-- A banner in the side's colours, lifted for the player to move and for the winner. -->
<div class="banner" class:dragon={side === Color.Black} class:raised={isActive || isWinner}>
    <span class="piece"><PieceIcon {side} /></span>
    <span class="who">
        <span class="name truncate">{session.getPlayerName(playerState.playerId)}</span>
        <span class="house">{session.sideName(side)}</span>
    </span>
    <span class="sr-only">{spoken}</span>
    <span class="tally" aria-hidden="true">
        <span class="count">{steps}</span><span class="caption">to valley</span>
        {#if hasMoons}
            <span class="count quiet">{moons}</span><span class="caption">moons</span>
        {/if}
    </span>
</div>

<style>
    .banner {
        --rise: 1px;
        --field: var(--kv-stag-field);
        --edge: var(--kv-stag-edge);
        display: flex;
        align-items: center;
        gap: 10px;
        height: 60px;
        margin-bottom: 5px;
        padding: 0 12px 0 6px;
        border-radius: 6px 6px 18px 18px;
        background: var(--field);
        color: var(--kv-banner-ink);
        box-shadow:
            inset 0 0 0 2px var(--edge),
            0 var(--rise) 0 rgb(0 0 0 / 0.5),
            0 calc(var(--rise) + 1px) 8px rgb(0 0 0 / 0.35);
        transition:
            transform 0.2s,
            box-shadow 0.2s;
    }

    .banner.dragon {
        --field: var(--kv-dragon-field);
        --edge: var(--kv-dragon-edge);
        color: var(--kv-banner-ink-dark);
    }

    .piece {
        flex-shrink: 0;
        width: 44px;
        height: 54px;
    }

    .who {
        display: flex;
        flex-direction: column;
        min-width: 0;
        flex: 1;
        line-height: 1.15;
    }

    .name {
        font-size: 17px;
        font-weight: 700;
    }

    .house {
        font-size: 12px;
        letter-spacing: 0.12em;
        text-transform: uppercase;
        opacity: 0.8;
    }

    .tally {
        display: grid;
        grid-template-columns: 2ch max-content;
        column-gap: 4px;
        align-items: baseline;
        line-height: 1.15;
    }

    .count {
        text-align: right;
        font-size: 16px;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
    }

    .count.quiet {
        font-size: 14px;
    }

    .caption {
        font-size: 12px;
        opacity: 0.8;
    }

    .raised {
        --rise: 5px;
        transform: translateY(-3px);
    }
</style>

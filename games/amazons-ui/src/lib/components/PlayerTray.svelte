<script lang="ts">
    import { Color } from '@tabletop/common'
    import type { HydratedAmazonsPlayerState } from '@tabletop/amazons'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import AmazonIcon from './AmazonIcon.svelte'

    let { playerState }: { playerState: HydratedAmazonsPlayerState } = $props()

    const session = getGameSession()

    const isActive = $derived(session.gameState.activePlayerIds.includes(playerState.playerId))
    const isWinner = $derived(
        session.gameState.result !== undefined &&
            session.gameState.winningPlayerIds.includes(playerState.playerId)
    )
    const color = $derived(session.colorOf(playerState.playerId))
    const territory = $derived(session.gameState.board.territory())
    const own = $derived(territory[color])
    const free = $derived(session.gameState.board.movableAmazons(color).length)
    const spoken = $derived(
        `${color === Color.White ? 'White' : 'Black'}${isWinner ? ', winner' : isActive ? ', playing' : ''}: ${own} squares sealed off, ${territory.contested} contested, ${free} of 4 amazons free to move`
    )
</script>

<!-- A slab of the board's stone, raised for the player to move and for the winner. -->
<div class="slab" class:raised={isActive || isWinner}>
    <span class="piece"><AmazonIcon {color} /></span>
    <span class="name truncate">{session.getPlayerName(playerState.playerId)}</span>
    <span class="sr-only">{spoken}</span>
    <span class="tally" aria-hidden="true">
        <span class="count">{own}</span><span class="caption">sealed</span>
        <span class="count quiet">{free}</span><span class="caption">free</span>
    </span>
</div>

<style>
    .slab {
        --rise: 1px;
        display: flex;
        align-items: center;
        gap: 10px;
        height: 56px;
        margin-bottom: 5px;
        padding: 0 10px 0 6px;
        border-radius: 8px;
        background: var(--amazons-slab);
        color: var(--amazons-ink);
        box-shadow:
            inset 0 0 0 1px rgb(60 50 30 / 0.35),
            inset 0 1px 0 rgb(255 250 230 / 0.45),
            0 var(--rise) 0 #6d6350,
            0 calc(var(--rise) + 1px) 8px rgb(10 15 5 / 0.35);
        transition:
            transform 0.2s,
            box-shadow 0.2s;
    }

    .piece {
        flex-shrink: 0;
        width: 34px;
        height: 50px;
    }

    .name {
        min-width: 0;
        flex: 1;
        font-size: 17px;
        font-weight: 600;
    }

    .tally {
        display: grid;
        grid-template-columns: 2.2ch max-content;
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
        font-size: 13px;
        color: var(--amazons-ink-quiet);
    }

    .caption {
        font-size: 12px;
        color: var(--amazons-ink-quiet);
    }

    .raised {
        --rise: 5px;
        transform: translateY(-3px);
        box-shadow:
            inset 0 0 0 1px rgb(60 50 30 / 0.35),
            inset 0 1px 0 rgb(255 250 230 / 0.45),
            0 var(--rise) 0 #6d6350,
            0 8px 14px rgb(10 15 5 / 0.4);
    }
</style>

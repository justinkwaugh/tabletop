<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { historyEntries } from '$lib/history/historyEntries.js'
    import HistoryEntryLine from './HistoryEntryLine.svelte'
    import { holdTallest } from './holdTallest.js'
    import GameEndPanel from './GameEndPanel.svelte'

    const session = getGameSession()

    // The ending takes the panel's place, so the height it holds keeps the board still.
    const ended = $derived(session.gameState.result !== undefined && !session.isViewingHistory)
    const acting = $derived(session.canMove || session.canPush)
    const board = $derived(session.gameState.board)

    const lastEntry = $derived(historyEntries(session.actions, session.seating).at(-1))
    const firstMove = $derived(
        session.myPlayer !== undefined && !session.gameState.kingMayMove(session.myPlayer.id)
    )
    const chosenName = $derived(
        session.chosenPiece ? board.geometry.name(session.chosenPiece.cell) : undefined
    )
</script>

<!-- One row: the last move while you wait, the prompt on your turn, the winner at the end. -->
<div class="panel" {@attach holdTallest}>
    {#if ended}
        <GameEndPanel />
    {:else if session.isViewingHistory || !acting}
        {#if lastEntry}
            <HistoryEntryLine entry={lastEntry} brief />
        {:else}
            <span>{session.isViewingHistory ? 'The game begins' : 'Waiting for the Stag'}</span>
        {/if}
    {:else if session.chosenPillar}
        <span
            >Push the pillar on <b>{board.geometry.name(session.chosenPillar.cell)}</b> a step</span
        >
    {:else if session.chosenPiece && chosenName}
        <span
            >Slide your {board.isKing(session.chosenPiece.id) ? 'king' : 'soldier'} on
            <b>{chosenName}</b> as far as it goes</span
        >
    {:else if firstMove}
        <span>Open with a soldier</span>
    {:else if session.canPush}
        <span>Move a piece, or spend a moon to push a pillar</span>
    {:else}
        <span>Choose a piece to slide</span>
    {/if}
</div>

<style>
    .panel {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: center;
        gap: 4px 10px;
        min-height: 50px;
        padding: 4px 16px;
        text-align: center;
        font-size: 18px;
        letter-spacing: 0.02em;
        color: var(--kv-ink);
    }

    b {
        font-weight: 700;
        font-variant-numeric: tabular-nums;
    }

    @media (max-width: 639px) {
        .panel {
            font-size: 16px;
            padding: 4px 8px;
        }
    }
</style>

<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { historyEntries } from '$lib/history/historyEntries.js'
    import HistoryEntryLine from './HistoryEntryLine.svelte'
    import GameEndPanel from './GameEndPanel.svelte'
    import { holdTallest } from './holdTallest.js'

    const session = getGameSession()

    const ended = $derived(
        (session.gameState.result !== undefined || session.gameCall !== undefined) &&
            !session.isViewingHistory
    )
    const acting = $derived(session.canDraw || session.canRemove)
    const lastEntry = $derived(
        historyEntries(session.actions.slice(0, session.gameState.actionCount)).at(-1)
    )
    const lines = $derived(session.turnLines.length)
    const waitingFor = $derived(session.gameState.activePlayerIds[0])
</script>

<div class="panel" {@attach holdTallest}>
    {#if ended}
        <GameEndPanel />
    {:else if session.isViewingHistory || !acting}
        {#if lastEntry}
            <HistoryEntryLine entry={lastEntry} brief />
        {:else if session.isViewingHistory}
            <span>The suburb is laid out</span>
        {:else}
            <span
                >Waiting for {waitingFor
                    ? session.getPlayerName(waitingFor)
                    : 'the first player'}</span
            >
        {/if}
    {:else if session.pickedCell !== undefined}
        <span>Tap the house again to take it</span>
    {:else if session.canDraw && session.canRemove}
        <span
            >{lines === 0
                ? 'Choose two streets for lines, and a house'
                : 'Choose another street, and a house'}</span
        >
    {:else if session.canDraw}
        <span
            >{lines === 0
                ? session.gameState.isFirstTurn()
                    ? 'Choose two streets that meet, to open'
                    : 'Choose two streets that meet'
                : 'Choose a second street, from the first'}</span
        >
    {:else if session.drawableEdges.size === 0 && lines === 0}
        <span>No street is free for you: choose a house</span>
    {:else}
        <span>Choose a house not beside a building</span>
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
        letter-spacing: 0.01em;
        color: var(--sc-ink);
    }

    @media (max-width: 639px) {
        .panel {
            font-size: 15px;
            padding: 4px 8px;
        }
    }

    /* Narrower than 375 a few prompts wrap: every message keeps two rows' room, so none moves
       the board. */
    @media (max-width: 370px) {
        .panel {
            min-height: 70px;
            align-content: center;
        }
    }
</style>

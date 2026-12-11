<script lang="ts">
    import { Color } from '@tabletop/common'
    import { squareName } from '@tabletop/amazons'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { historyEntries } from '$lib/history/historyEntries.js'
    import HistoryEntryLine from './HistoryEntryLine.svelte'
    import { holdTallest } from './holdTallest.js'
    import GameEndPanel from './GameEndPanel.svelte'

    const session = getGameSession()

    // The ending takes the panel's place, so the height it holds keeps the board still.
    const ended = $derived(session.gameState.result !== undefined && !session.isViewingHistory)
    const acting = $derived(session.canMove || session.canShoot)

    const lastEntry = $derived(historyEntries(session.actions).at(-1))
    // Once no region holds both sides, the game is as good as counted.
    const sealed = $derived.by(() => {
        const territory = session.gameState.board.territory()
        return territory.sealed ? territory : undefined
    })
</script>

<!-- One row: the last move while you wait, the prompt on your turn, the winner at the end. -->
<div class="panel" {@attach holdTallest}>
    {#if ended}
        <GameEndPanel />
    {:else}
        {#if session.isViewingHistory || !acting}
            {#if lastEntry}
                <HistoryEntryLine entry={lastEntry} brief />
            {:else}
                <span>{session.isViewingHistory ? 'The game begins' : 'Waiting for White'}</span>
            {/if}
        {:else if session.shooter}
            <span>Shoot an arrow from <b>{squareName(session.shooter.square)}</b></span>
        {:else if session.chosen}
            <span>Move the amazon on <b>{squareName(session.chosen.square)}</b> like a queen</span>
        {:else if session.canSwap}
            <span
                >Choose an amazon to move, or <button
                    type="button"
                    class="inline"
                    onclick={() => session.swapColors()}>Swap</button
                > to play White</span
            >
        {:else}
            <span>Choose an amazon to move</span>
        {/if}
        {#if sealed}
            <span class="sealed" title="Empty squares each side has to itself"
                >Sealed · White {sealed[Color.White]} – {sealed[Color.Black]} Black</span
            >
        {/if}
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
        color: var(--amazons-ink);
    }

    b {
        font-weight: 700;
        font-variant-numeric: tabular-nums;
    }

    .sealed {
        padding: 0 8px;
        border-radius: 999px;
        font-size: 14px;
        font-weight: 600;
        background: var(--amazons-panel-inset);
        box-shadow: inset 0 0 0 1px var(--amazons-panel-rule);
        white-space: nowrap;
    }

    .inline {
        padding: 0 8px;
        margin-left: 2px;
        border-radius: 8px;
        font-size: inherit;
        font-weight: 600;
        color: var(--amazons-ink);
        background: var(--amazons-panel-inset);
        box-shadow:
            inset 0 0 0 1.5px var(--amazons-toggle-on),
            0 1px 2px rgb(30 25 10 / 0.25);
    }

    @media (hover: hover) {
        .inline:hover {
            background: var(--amazons-panel-hover);
        }
    }

    @media (max-width: 639px) {
        .panel {
            font-size: 16px;
            padding: 4px 8px;
        }
    }
</style>

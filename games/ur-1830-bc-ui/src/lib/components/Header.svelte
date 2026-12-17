<script lang="ts">
    import { KINGDOMS, MachineState } from '@tabletop/ur-1830-bc'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { phaseName } from '$lib/utils/phase.js'

    const session = getGameSession()
    const gameState = $derived(session.gameState)

    const turn = $derived.by(() => {
        if (session.isViewingHistory) return 'History'
        if (gameState.result || gameState.machineState === MachineState.EndOfGame) return 'The end'
        if (session.isMyTurn) {
            return session.turnKingdomId && gameState.machineState === MachineState.StateTurn
                ? `Your turn · ${KINGDOMS[session.turnKingdomId].name}`
                : 'Your turn'
        }
        const playerId = gameState.activePlayerIds[0]
        return playerId ? `${session.nameOf(playerId)}’s turn` : ''
    })

    const ended = $derived(
        gameState.result !== undefined || gameState.machineState === MachineState.EndOfGame
    )
    const phase = $derived(
        gameState.rounds.series.length === 0
            ? phaseName(gameState.machineState)
            : ended
              ? `Round ${gameState.rounds.series.length}`
              : `Round ${gameState.rounds.series.length} · ${phaseName(gameState.machineState)}`
    )
</script>

<header class="header">
    <span class="titles">
        <span class="turn">{turn}</span>
        <span class="phase">{phase}</span>
    </span>
    <span class="spacer"></span>
    {#if !ended && (session.hasLocalSelection || session.undoableAction)}
        <button type="button" class="undo" disabled={session.busy} onclick={() => session.undo()}
            >Undo</button
        >
    {/if}
</header>

<style>
    .header {
        display: flex;
        gap: 14px;
        align-items: baseline;
        height: 42px;
        padding: 6px 16px 0;
        color: var(--ur-shell);
        font-family: 'Ur Cinzel', serif;
    }
    .titles {
        display: flex;
        gap: 14px;
        align-items: baseline;
        min-width: 0;
    }
    .turn,
    .phase {
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .turn {
        flex-shrink: 0;
        font-size: 20px;
        font-weight: 800;
    }
    .phase {
        font-size: 14px;
        font-weight: 700;
        opacity: 0.85;
    }
    .spacer {
        flex: 1;
    }
    .undo {
        align-self: center;
        padding: 3px 14px;
        border: 2px solid var(--ur-shell);
        border-radius: 6px;
        font-family: 'Ur Inter', sans-serif;
        font-size: 14px;
        font-weight: 700;
    }
    .undo:disabled {
        opacity: 0.5;
    }
    @media (max-width: 639px) {
        /* Turn above round, so neither wraps in a narrow column. */
        .header {
            align-items: center;
            height: auto;
            min-height: 40px;
            padding: 4px 8px 2px;
            gap: 8px;
        }
        .titles {
            flex-direction: column;
            align-items: flex-start;
            gap: 0;
            line-height: 1.15;
        }
        .turn {
            flex-shrink: 1;
            max-width: 100%;
        }
        .turn {
            font-size: 16px;
        }
        .phase {
            font-size: 12px;
        }
    }
</style>

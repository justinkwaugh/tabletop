<script lang="ts">
    import { PlayerName } from '@tabletop/frontend-components'
    import { MachineState } from '@tabletop/great-zimbabwe'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { phaseName, shortPhaseName } from '$lib/utils/phase.js'

    const session = getGameSession()
    const gameState = $derived(session.gameState)

    const ended = $derived(
        gameState.result !== undefined || gameState.machineState === MachineState.EndOfGame
    )

    const title = $derived.by(() => {
        if (session.isViewingHistory) return 'History'
        if (ended) return 'End of game'
        if (session.isMyTurn) return 'Your turn'
        return undefined
    })
    const turnPlayerId = $derived(gameState.activePlayerIds[0])

    const canUndo = $derived(session.hasLocalSelection || !!session.undoableAction)

    const round = $derived(gameState.rounds.series.length)
    const phaseLine = (name: string) =>
        round === 0 ? name : ended ? `Round ${round}` : `Round ${round} · ${name}`
    const phase = $derived(phaseLine(phaseName(gameState.machineState)))
    const shortPhase = $derived(phaseLine(shortPhaseName(gameState.machineState)))
</script>

<header class="header">
    <span class="titles">
        <span class="turn gz-display">
            {#if title}
                {title}
            {:else if turnPlayerId}
                <PlayerName
                    playerId={turnPlayerId}
                    possessive
                    capitalization="none"
                    backgroundOpacity={0}
                /> turn
            {/if}
        </span>
        <span class="phase wide">{phase}</span>
        <span class="phase narrow">{shortPhase}</span>
    </span>
    <span class="spacer"></span>
    <button type="button" class="gz-button quiet cards" onclick={() => session.showCards()}
        >Cards</button
    >
    {#if !ended && (canUndo || session.redoableAction)}
        <button
            type="button"
            class="gz-button quiet"
            disabled={!canUndo || (session.busy && !session.hasLocalSelection)}
            onclick={() => session.undo()}>Undo</button
        >
        <button
            type="button"
            class="gz-button quiet"
            disabled={session.busy || session.isViewingHistory || !session.redoableAction}
            onclick={() => session.redo()}>Redo</button
        >
    {/if}
    <button
        type="button"
        class="gz-button quiet aid gz-display"
        aria-label="Player aid"
        aria-haspopup="dialog"
        onclick={() => (session.aidOpen = true)}>?</button
    >
</header>

<style>
    .header {
        display: flex;
        gap: 8px;
        align-items: center;
        min-height: 46px;
        padding: 4px 12px;
        background: var(--gz-earth);
    }
    .titles {
        display: flex;
        gap: 12px;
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
        font-size: 22px;
        font-weight: 700;
        color: var(--gz-ochre);
    }
    .turn :global(span) {
        padding: 0;
        font-weight: inherit;
    }
    .phase {
        font-size: 14px;
        font-weight: 600;
        color: var(--gz-bone-dim);
    }
    .spacer {
        flex: 1;
    }
    .header :global(.gz-button) {
        min-height: 32px;
        padding: 3px 12px;
        font-size: 13px;
    }
    .header :global(.gz-button.aid) {
        width: 32px;
        height: 32px;
        padding: 0;
        border-radius: 50%;
        font-size: 17px;
    }
    .narrow {
        display: none;
    }
    /* The cards have a column of their own on a wide screen and on a phone; only between the
       two, where there is no room for it, does the header open them. */
    @media (min-width: 1280px), (max-width: 639px) {
        .cards {
            display: none;
        }
    }
    @media (max-width: 639px) {
        .wide {
            display: none;
        }
        .narrow {
            display: inline;
        }
        .header {
            min-height: 42px;
            padding: 3px 8px;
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
            font-size: 17px;
        }
        .phase {
            font-size: 11.5px;
        }
    }
</style>

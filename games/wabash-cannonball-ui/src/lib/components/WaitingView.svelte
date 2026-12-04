<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { lastStep } from '$lib/utils/history.js'
    import { waitingLine } from '$lib/utils/waiting.js'
    import ActionLines from './ActionLines.svelte'

    const gameSession = getGameSession()

    // The last step's actions (a turn in progress shows all of it), then who is being waited on.
    const step = $derived(
        lastStep(gameSession.actions.toSorted((a, b) => (a.index ?? 0) - (b.index ?? 0)))
    )
    const line = $derived(
        waitingLine(gameSession.gameState, (playerId) => gameSession.getPlayerName(playerId))
    )
</script>

<div class="waiting-view">
    {#if step.length > 0}
        <div class="last"><ActionLines actions={step} /></div>
    {/if}
    {#if line}
        <p class="waiting">{line}</p>
    {/if}
</div>

<style>
    .waiting-view {
        padding: 8px 14px 10px;
        font-size: 14px;
    }

    .last {
        max-height: 9.5em;
        overflow-y: auto;
        border-bottom: 1px dashed var(--wc-line);
        padding-bottom: 4px;
    }

    .waiting {
        margin: 0;
        padding-top: 6px;
        color: var(--wc-ink-soft);
        font-size: 15px;
    }

    @media (max-width: 639px) {
        .waiting-view {
            padding: 6px 10px 8px;
            font-size: 13px;
        }
    }
</style>

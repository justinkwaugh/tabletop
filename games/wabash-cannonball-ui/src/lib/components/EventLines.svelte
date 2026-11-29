<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { eventActions, viewedStep } from '$lib/utils/history.js'
    import ActionLines from './ActionLines.svelte'

    const gameSession = getGameSession()

    // What the last step set off (a Chicago Dividend, the Wabash opening, General Dividends),
    // shown above the next panel. It never changes the map.
    const events = $derived(
        eventActions(
            viewedStep(gameSession.actions.toSorted((a, b) => (a.index ?? 0) - (b.index ?? 0)))
        )
    )
</script>

{#if events.length > 0}
    <div class="events" aria-label="Events">
        <ActionLines actions={events} />
    </div>
{/if}

<style>
    .events {
        border-bottom: 1px dashed var(--wc-line);
        padding: 8px 14px;
        font-size: 14px;
    }

    @media (max-width: 639px) {
        .events {
            padding: 6px 10px;
            font-size: 13px;
        }
    }
</style>

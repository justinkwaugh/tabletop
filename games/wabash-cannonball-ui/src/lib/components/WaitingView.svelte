<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { waitingLine } from '$lib/utils/waiting.js'

    const gameSession = getGameSession()

    const line = $derived(
        waitingLine(gameSession.gameState, (playerId) => gameSession.getPlayerName(playerId))
    )
</script>

{#if line}
    <p class="waiting">{line}</p>
{/if}

<style>
    .waiting {
        margin: 0;
        padding: 12px 14px;
        color: var(--wc-ink-soft);
        font-size: 15px;
    }
</style>

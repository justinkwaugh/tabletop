<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { waitingFor } from '$lib/utils/waiting.js'
    import SeatName from './SeatName.svelte'

    const gameSession = getGameSession()

    const waiting = $derived(
        gameSession.isViewingHistory ? undefined : waitingFor(gameSession.gameState)
    )
</script>

<div class="waiting">
    {#if waiting}
        <div class="next"><SeatName playerId={waiting.playerId} /> {waiting.doing}</div>
    {/if}
</div>

<style>
    .waiting {
        display: flex;
        flex-direction: column;
        gap: 6px;
        font-size: 15px;
    }

    .next {
        color: var(--pr-ink-soft);
    }
</style>

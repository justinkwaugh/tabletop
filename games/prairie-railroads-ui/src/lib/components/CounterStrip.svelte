<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { counters } from '$lib/utils/growth.js'

    const gameSession = getGameSession()

    const counts = $derived(counters(gameSession.gameState))
</script>

<div class="counters">
    <span>PD <b>{counts.dividendsPlayed}</b> of {counts.dividendsTotal}</span>
    <span>Deck <b>{counts.deck}</b></span>
</div>

<style>
    .counters {
        position: absolute;
        top: 8px;
        right: 10px;
        display: flex;
        gap: 6px;
        font-size: 12px;
    }

    .counters span {
        border: 1px solid var(--pr-line);
        border-radius: 10px;
        padding: 1px 8px;
        background: var(--pr-pill);
        white-space: nowrap;
    }

    @media (max-width: 639px) {
        .counters {
            position: static;
            justify-content: flex-end;
        }
    }
</style>

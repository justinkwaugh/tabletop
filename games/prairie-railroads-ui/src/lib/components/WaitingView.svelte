<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { growthResult } from '$lib/utils/growth.js'
    import { waitingFor } from '$lib/utils/waiting.js'
    import CardFace from './CardFace.svelte'
    import GrowthResult from './GrowthResult.svelte'
    import SeatName from './SeatName.svelte'

    const gameSession = getGameSession()

    const state = $derived(gameSession.gameState)
    const waiting = $derived(gameSession.isViewingHistory ? undefined : waitingFor(state))
    const growth = $derived(growthResult(state, gameSession.actions))
</script>

<div class="waiting">
    {#if state.cardInPlay}
        <div class="last">
            <SeatName playerId={state.turnPlayerId()} />
            {state.cardInPlay.drawn ? 'drew' : 'played'}
            <CardFace card={state.cardInPlay} small />
        </div>
        {#if growth}
            <GrowthResult result={growth} />
        {/if}
    {/if}
    {#if waiting}
        <div class="next"><SeatName playerId={waiting.playerId} /> {waiting.doing}</div>
    {/if}
</div>

<style>
    .waiting {
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding-right: 160px;
        font-size: 15px;
    }

    .last {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
    }

    .next {
        border-top: 1px dashed var(--pr-line);
        padding-top: 6px;
        color: var(--pr-ink-soft);
    }

    .waiting > .next:first-child {
        border-top: none;
        padding-top: 0;
    }

    @media (max-width: 639px) {
        .waiting {
            padding-right: 0;
            font-size: 14px;
        }
    }
</style>

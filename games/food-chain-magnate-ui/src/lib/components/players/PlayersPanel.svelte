<script lang="ts">
    import { flip } from 'svelte/animate'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { seatSettle } from '$lib/utils/seatSettle.js'
    import Company from './Company.svelte'

    const session = getGameSession()
    const gameState = $derived(session.gameState)

    const order = $derived.by(() => {
        const playing = gameState.turnManager.turnOrder
        const out = gameState.players
            .map((player) => player.playerId)
            .filter((playerId) => !playing.includes(playerId))
        return [...playing, ...out]
    })
    const settle = $derived(seatSettle(session.restoredSilently))
</script>

<div class="checks">
    {#each order as playerId (playerId)}
        <div animate:flip={settle}>
            <Company {playerId} />
        </div>
    {/each}
</div>

<style>
    .checks {
        display: flex;
        flex-direction: column;
        gap: 10px;
        padding: 4px 8px 14px;
    }
</style>

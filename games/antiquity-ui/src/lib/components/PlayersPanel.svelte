<script lang="ts">
    import { flip } from 'svelte/animate'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import PlayerCard from './PlayerCard.svelte'

    let { onvisit }: { onvisit: () => void } = $props()

    const session = getGameSession()
    const players = $derived(
        session.gameState.turnManager.turnOrder.map((playerId) =>
            session.gameState.getPlayerState(playerId)
        )
    )
</script>

<div class="players">
    {#each players as player (player.playerId)}
        <div animate:flip={{ duration: 350 }}><PlayerCard {player} {onvisit} /></div>
    {/each}
</div>

<style>
    .players {
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding-bottom: 8px;
    }
</style>

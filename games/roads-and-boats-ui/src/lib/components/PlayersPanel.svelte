<script lang="ts">
    import { flip } from 'svelte/animate'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import PlayerCard from './PlayerCard.svelte'

    const session = getGameSession()
</script>

<div class="players">
    {#each session.gameState.inOrder() as player, index (player.playerId)}
        <div animate:flip={{ duration: 350 }}><PlayerCard {player} place={index + 1} /></div>
    {/each}
</div>

<style>
    .players {
        display: flex;
        flex-direction: column;
        gap: 11px;
        padding: 10px 14px 14px 11px;
        font-size: 16px;
    }
</style>

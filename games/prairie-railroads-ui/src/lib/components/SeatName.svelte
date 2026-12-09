<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    let { playerId, possessive = false }: { playerId: string; possessive?: boolean } = $props()

    const gameSession = getGameSession()

    const name = $derived(gameSession.getPlayerName(playerId))
</script>

<span class="seat-name" style:--seat={gameSession.colors.getPlayerUiColor(playerId)}
    >{possessive ? `${name}’s` : name}</span
>

<style>
    .seat-name {
        border-bottom: 3px solid var(--seat);
        font-weight: 700;
    }
</style>

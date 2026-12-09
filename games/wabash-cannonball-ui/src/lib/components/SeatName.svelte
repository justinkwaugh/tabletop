<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    // A seat's name in bold after a dot in the seat's colour, as the auction's chips draw it.
    let { playerId, possessive = false }: { playerId: string; possessive?: boolean } = $props()

    const gameSession = getGameSession()
    const name = $derived(gameSession.getPlayerName(playerId))
</script>

<span class="seat-name" style:--seat={gameSession.colors.getPlayerUiColor(playerId)}
    >{possessive ? `${name}’s` : name}</span
>

<style>
    .seat-name {
        font-weight: 700;
        white-space: nowrap;
    }

    .seat-name::before {
        display: inline-block;
        width: 0.55em;
        height: 0.55em;
        margin-right: 0.35em;
        border-radius: 50%;
        background: var(--seat);
        content: '';
        vertical-align: 0.08em;
    }
</style>

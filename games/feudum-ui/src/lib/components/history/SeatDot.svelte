<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    let { playerId, size }: { playerId: string; size: number } = $props()

    const gameSession = getGameSession()

    let name = $derived(gameSession.getPlayerName(playerId))
</script>

<svg width={size} height={size} viewBox="0 0 24 24" role="img" aria-label={name} data-seat-dot>
    <title>{name}</title>
    <circle
        cx="12"
        cy="12"
        r="10.7"
        fill={gameSession.paintOf(playerId).fill}
        stroke="var(--feudum-map-ink)"
        stroke-width="2"
    ></circle>
</svg>

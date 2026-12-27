<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    // A player's home marker.
    let { playerId, size = 26 }: { playerId: string; size?: number } = $props()

    const session = getGameSession()
</script>

<svg
    width={size}
    height={size}
    viewBox="-24 -26 48 50"
    role="img"
    aria-label="home of {session.getPlayerName(playerId)}"
    ><path d="M-19 20V-4L0-22L19-4V20Z" fill={session.colorOf(playerId)}></path></svg
>

<style>
    svg {
        display: block;
        flex: none;
    }

    path {
        stroke: var(--rb-ink);
        stroke-width: 4;
        stroke-linejoin: round;
    }
</style>

<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    // A seat's chip: its initial on a disc in the seat's colour.
    let { playerId, size = 26 }: { playerId: string; size?: number } = $props()

    const gameSession = getGameSession()

    const name = $derived(gameSession.getPlayerName(playerId))
    const paint = $derived(gameSession.seatPaint(playerId))
</script>

<span
    class="chip"
    style:--size="{size}px"
    style:--player={paint.fill}
    style:--player-ink={paint.ink}
    style:--player-edge={paint.edge}
    aria-hidden="true">{name.slice(0, 1).toUpperCase()}</span
>

<style>
    .chip {
        display: inline-flex;
        flex: none;
        align-items: center;
        justify-content: center;
        width: var(--size);
        height: var(--size);
        border-radius: 50%;
        background: var(--player);
        box-shadow: inset 0 0 0 1.5px var(--player-edge, transparent);
        color: var(--player-ink);
        font-family: var(--lw-chip-font, 'LW Baskerville', Georgia, serif);
        font-size: calc(var(--size) * 0.6);
        font-weight: 700;
        line-height: 1;
    }
</style>

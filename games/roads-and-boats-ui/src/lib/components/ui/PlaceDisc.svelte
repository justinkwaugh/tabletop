<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    // A place in the order of play, in the color of the player who has it.
    let {
        place,
        playerId,
        size = 52
    }: { place: number; playerId?: string; size?: number } = $props()

    const session = getGameSession()
</script>

<span
    class:free={!playerId}
    style:--size="{size}px"
    style:color={playerId && session.inkOn(playerId)}
    style:background={playerId && session.colorOf(playerId)}>{place}</span
>

<style>
    span {
        display: grid;
        flex: 0 1 var(--size);
        place-items: center;
        width: var(--size);
        max-width: 100%;
        aspect-ratio: 1;
        border: calc(1px + var(--size) * 0.028) solid var(--rb-ink);
        border-radius: 50%;
        font: 900 calc(var(--size) * 0.5) / 1 var(--rb-cut);
    }

    .free {
        color: var(--rb-ink);
        background: var(--rb-paper);
    }
</style>

<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { plaqueArt } from '$lib/utils/art.js'
    import { pieceColors } from '$lib/utils/palette.js'

    let {
        playerId,
        size = 24,
        named = true
    }: { playerId: string; size?: number; named?: boolean } = $props()

    const session = getGameSession()
    const color = $derived(session.colors.getPlayerColor(playerId))
    const plaque = $derived(plaqueArt(color))
    const colors = $derived(pieceColors(color))
</script>

<span class="holder">
    {#if plaque}
        <img src={plaque} alt="" style:width="{size}px" style:height="{size}px" />
    {:else}
        <span
            class="seat"
            style:width="{size * 0.6}px"
            style:height="{size * 0.6}px"
            style:background={colors.fill}
            style:border-color={colors.outline}
        ></span>
    {/if}
    {#if named}<span class="name">{session.nameOf(playerId)}</span>{/if}
</span>

<style>
    .holder {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        vertical-align: middle;
    }
    img {
        flex-shrink: 0;
        border-radius: 3px;
        object-fit: cover;
    }
    .seat {
        flex-shrink: 0;
        border: 2px solid;
        border-radius: 50%;
    }
    .name {
        font-weight: 700;
    }
</style>

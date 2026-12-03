<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { seatCircleInk } from '$lib/utils/seatCircle.js'

    let {
        playerId,
        named = false
    }: {
        playerId: string
        // Named for the seat in full where nothing around it says who it is; otherwise hidden,
        // and what holds it carries the name.
        named?: boolean
    } = $props()

    const gameSession = getGameSession()

    const name = $derived(gameSession.getPlayerName(playerId))
</script>

<!-- A seat as a circle in its colour with its initial. The holder sets its size with
     --circle-size and --circle-font. -->
<span
    class="seat-circle"
    role={named ? 'img' : undefined}
    aria-label={named ? name : undefined}
    aria-hidden={named ? undefined : 'true'}
    style:background={gameSession.colors.getPlayerUiColor(playerId)}
    style:color={seatCircleInk(gameSession.colors.getPlayerColor(playerId))}
    >{name.slice(0, 1)}</span
>

<style>
    .seat-circle {
        display: inline-flex;
        flex: none;
        align-items: center;
        justify-content: center;
        width: var(--circle-size, 26px);
        height: var(--circle-size, 26px);
        box-sizing: border-box;
        border-radius: 50%;
        box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--pr-ink) 45%, transparent);
        font-family: 'Prairie Alegreya', Georgia, serif;
        font-size: var(--circle-font, 15px);
        font-style: normal;
        font-weight: 700;
        line-height: 1;
    }
</style>

<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    let {
        playerId,
        x,
        y,
        size = 30
    }: {
        playerId: string
        x: number
        y: number
        size?: number
    } = $props()

    const gameSession = getGameSession()

    const color = $derived(gameSession.colors.getPlayerUiColor(playerId))
    const textColor = $derived(gameSession.colors.getPlayerTextColorValue(playerId))
    const initial = $derived(gameSession.getPlayerName(playerId).charAt(0).toUpperCase())
</script>

<g transform="translate({x} {y})" class="player-token">
    <rect
        x={-size / 2}
        y={-size / 2}
        width={size}
        height={size}
        rx="4"
        fill={color}
        stroke="#1d140b"
        stroke-width="1.6"
    ></rect>
    <text y={size * 0.2} fill={textColor} font-size={size * 0.6}>{initial}</text>
</g>

<style>
    text {
        font-family: 'Libre Baskerville', Georgia, serif;
        font-weight: 700;
        text-anchor: middle;
        pointer-events: none;
    }
</style>

<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    const gameSession = getGameSession()
    const { x, y, align = 'start' } = $derived(gameSession.geometry.layout.title)
    const lines = $derived(gameSession.map.name.split(' '))
</script>

<g transform={`translate(${x}, ${y})`}>
    {#each lines as line, index (index)}
        <text x="0" y={36 + index * 38} text-anchor={align} class="title">{line}</text>
    {/each}
</g>

<style>
    .title {
        font-family: 'Ostbahn Alegreya', Georgia, serif;
        font-size: 34px;
        font-weight: 700;
        fill: #1b2b44;
    }
</style>

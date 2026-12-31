<script lang="ts">
    import { CustomFont } from '@tabletop/frontend-components'
    import AlegreyaSans500 from '$lib/fonts/AlegreyaSans-500.woff2'
    import AlegreyaSans700 from '$lib/fonts/AlegreyaSans-700.woff2'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import PlayerPanel from './PlayerPanel.svelte'
    import ScoreSheet from './ScoreSheet.svelte'

    const gameSession = getGameSession()
</script>

<CustomFont
    fontFamily="Vira Alegreya Sans"
    url={AlegreyaSans500}
    format="woff2"
    fontWeight="400 500"
/>
<CustomFont fontFamily="Vira Alegreya Sans" url={AlegreyaSans700} format="woff2" fontWeight="700" />

<div class="players space-y-2">
    {#each gameSession.seatsFromMe as playerId (playerId)}
        <PlayerPanel {playerId} />
    {/each}
    <section class="sheet" aria-label="Score sheet">
        <ScoreSheet />
    </section>
</div>

<style>
    /* Alegreya Sans runs small and sets its figures old-style: the sizes under it are a tenth
       larger than the page's, on lines no taller, and its figures all stand on the line, one
       width each. */
    .players {
        font-family: 'Vira Alegreya Sans', sans-serif;
        font-variant-numeric: lining-nums tabular-nums;
        word-spacing: 0.04em;
        line-height: 1.36;
    }

    .sheet {
        padding: 6px 4px;
        border-radius: 10px;
        border: 1px solid #8a7346;
        background: #f4ead2;
        color: #2f2414;
        font-size: 0.94rem;
    }
</style>

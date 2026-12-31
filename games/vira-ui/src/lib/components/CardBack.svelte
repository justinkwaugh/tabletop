<script lang="ts">
    import { ClassicBack } from '$lib/images/classicCards.generated.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    // The back of the viewer's pack: stripes for the minimalist one, the roses of 1894 for the classic.
    // Until those load, or if they fail, the stripes show.
    const gameSession = getGameSession()
    let loaded = $state(false)
</script>

<div class="back" aria-label="Face-down card">
    <div class="face" class:classic={gameSession.classicCards && loaded}>
        {#if gameSession.classicCards}
            <img src={ClassicBack} alt="" draggable="false" onload={() => (loaded = true)} />
        {/if}
    </div>
</div>

<style>
    /* A flat pattern of crossing stripes: one gradient on one card, nothing drawn offscreen
       (docs/phone-rendering.md). Its edge is a flat shape behind the face, as on the faces. */
    .back {
        position: relative;
        width: var(--card-w, 80px);
        height: calc(var(--card-w, 80px) * 1.6);
    }

    .back::before {
        content: '';
        position: absolute;
        inset: 1px 0 -1px;
        border-radius: calc(var(--card-w, 80px) * 0.08);
        background: rgb(0 0 0 / 0.45);
    }

    .face {
        position: relative;
        width: 100%;
        height: 100%;
        box-sizing: border-box;
        border-radius: calc(var(--card-w, 80px) * 0.08);
        border: calc(var(--card-w, 80px) * 0.06) solid #f7f3ec;
        background: repeating-linear-gradient(45deg, #9b2c2c 0 4px, #7d2121 4px 8px), #9b2c2c;
        outline: 1px solid #b9ae95;
        outline-offset: -1px;
        overflow: hidden;
    }

    .face.classic {
        border-width: 0;
        background: #ead9a8;
    }

    img {
        display: block;
        width: 100%;
        height: 100%;
        max-width: none;
        opacity: 0;
        pointer-events: none;
    }

    .classic img {
        opacity: 1;
    }
</style>

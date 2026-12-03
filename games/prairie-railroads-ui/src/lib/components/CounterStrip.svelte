<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { counters } from '$lib/utils/growth.js'

    // In a band the pill sits at the band's right end, outlined in the band's text colour.
    let { inBand = false }: { inBand?: boolean } = $props()

    const gameSession = getGameSession()

    const counts = $derived(counters(gameSession.gameState))
</script>

<div class="counters" class:in-band={inBand}>
    <span
        >PD <b>{counts.dividendsPlayed}</b> of {counts.dividendsTotal} · Deck
        <b>{counts.deck}</b></span
    >
</div>

<style>
    .counters {
        position: absolute;
        top: 12px;
        right: 12px;
        display: flex;
        font-size: 12.5px;
    }

    .counters span {
        border: 1px solid var(--pr-line);
        border-radius: 10px;
        padding: 3px 9px;
        background: var(--pr-pill);
        white-space: nowrap;
    }

    .counters b {
        font-family: 'Prairie Alegreya', Georgia, serif;
    }

    /* Outlined, not tinted, so it keeps the band's contrast. */
    .counters.in-band {
        position: static;
        margin-left: auto;
    }

    .counters.in-band span {
        border-color: currentColor;
        padding: 1px 8px;
        background: transparent;
    }

    @media (max-width: 639px) {
        .counters {
            position: static;
            justify-content: flex-end;
        }
    }
</style>

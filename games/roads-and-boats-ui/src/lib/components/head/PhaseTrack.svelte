<script lang="ts">
    import { PHASES } from '@tabletop/roads-and-boats'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { PHASE_NAMES } from '$lib/words/landWords.js'

    const session = getGameSession()

    const underWay = $derived(!session.inSetup && !session.over)
</script>

<ol class="track" aria-label="Phases of the turn">
    {#each PHASES as phase (phase)}
        {@const now = underWay && phase === session.phase}
        <li class:now aria-current={now ? 'step' : undefined}>{PHASE_NAMES[phase]}</li>
    {/each}
</ol>

<style>
    .track {
        display: flex;
        flex: none;
        align-items: stretch;
        margin: 0;
        padding: 6px 8px 6px 6px;
        list-style: none;
        background: var(--rb-ink);
    }

    li {
        display: flex;
        align-items: center;
        padding: 0 11px;
        border-radius: 3px;
        font: 900 18px/1 var(--rb-cut);
        color: #b3a78f;
    }

    .now {
        color: var(--rb-ink);
        background: var(--rb-board);
    }

    @container game (width >= 1080px) {
        li {
            padding: 0 16px;
            font-size: 21px;
        }
    }
</style>

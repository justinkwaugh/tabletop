<script lang="ts">
    import { PHASES } from '@tabletop/roads-and-boats'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { PHASE_NAMES } from '$lib/words/landWords.js'

    // The phases are stops along a road, and the piece stands at the one being played.
    const session = getGameSession()

    const at = $derived(session.inSetup || session.over ? -1 : PHASES.indexOf(session.phase))
</script>

<ol class="track" aria-label="Phases of the turn">
    {#each PHASES as phase, index (phase)}
        <li
            class:past={index < at}
            class:now={index === at}
            aria-current={index === at ? 'step' : undefined}
        >
            <span>{PHASE_NAMES[phase]}</span>
            <i></i>
        </li>
    {/each}
</ol>

<style>
    .track {
        display: flex;
        flex: none;
        margin: 0;
        padding: 0 10px;
        list-style: none;
    }

    li {
        position: relative;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        min-width: 92px;
        padding: 0 9px;
        font-size: 14px;
        font-weight: 700;
        line-height: 17px;
        letter-spacing: 0.07em;
        color: var(--rb-quiet);
    }

    li + li::before {
        position: absolute;
        right: 50%;
        bottom: 14px;
        width: 100%;
        height: 8px;
        border-block: 2px solid var(--rb-ink);
        background: var(--rb-paper);
        content: '';
    }

    i {
        z-index: 1;
        width: 14px;
        height: 14px;
        margin: 6px 0 3px;
        border: 2px solid var(--rb-ink);
        border-radius: 50%;
        background: var(--rb-paper);
    }

    .past i,
    li:is(.past, .now)::before {
        background: var(--rb-off);
    }

    .now {
        font-weight: 800;
        color: var(--rb-ink);
    }

    .now i {
        width: 20px;
        height: 20px;
        margin: 3px 0 0;
        background: var(--rb-ink);
    }

    @container game (width >= 1080px) {
        li {
            min-width: 112px;
            font-size: 15.5px;
        }
    }
</style>

<script lang="ts">
    import { PHASES } from '@tabletop/roads-and-boats'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { PHASE_NAMES } from '$lib/words/landWords.js'

    // The turn and its phase in a few letters, where there is no room for the names of them all.
    const session = getGameSession()

    const turn = $derived(session.gameState.turn)
    const at = $derived(PHASES.indexOf(session.phase))
</script>

<div class="stamp">
    {#if session.isViewingHistory}<span class="looking">History</span>{/if}
    {#if session.inSetup}<b>Setup</b>
    {:else if session.over}<span>Turn</span><b>{turn}</b>
    {:else}
        <span>Turn {turn}</span><b>{PHASE_NAMES[session.phase]}</b>
        <span class="stops" aria-hidden="true"
            >{#each PHASES as phase, index (phase)}<i
                    class:past={index < at}
                    class:now={index === at}
                ></i>{/each}</span
        >
    {/if}
</div>

<style>
    .stamp {
        display: flex;
        flex: none;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 2px;
        width: 92px;
        color: var(--rb-paper);
        background: var(--rb-ink);
    }

    span {
        font-size: 14px;
        font-weight: 700;
        line-height: 14px;
        color: #cfc3ab;
    }

    .looking {
        color: var(--rb-paper);
    }

    b {
        font: 900 20px/18px var(--rb-cut);
    }

    .stops {
        display: flex;
        gap: 9px;
        margin-top: 1px;
        line-height: 0;
    }

    i {
        position: relative;
        width: 8px;
        height: 8px;
        border: 1.5px solid #cfc3ab;
        border-radius: 50%;
    }

    i + i::before {
        position: absolute;
        top: 1.75px;
        right: calc(100% + 1.5px);
        width: 9px;
        height: 1.5px;
        background: #cfc3ab;
        content: '';
    }

    .past {
        background: #cfc3ab;
    }

    .now {
        border-color: var(--rb-paper);
        background: var(--rb-paper);
        transform: scale(1.4);
    }

    .looking ~ span,
    .looking {
        line-height: 13px;
    }
</style>

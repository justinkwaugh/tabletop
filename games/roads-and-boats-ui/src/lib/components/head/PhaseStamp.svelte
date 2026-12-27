<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { PHASE_NAMES } from '$lib/words/landWords.js'

    // The turn and its phase in a few letters, where there is no room for the names of them all.
    const session = getGameSession()

    const turn = $derived(session.gameState.turn)
</script>

<div class="stamp">
    {#if session.isViewingHistory}<span class="looking">History</span>{/if}
    {#if session.inSetup}<b>Setup</b>
    {:else if session.over}<span>Turn</span><b>{turn}</b>
    {:else}<span>Turn {turn}</span><b>{PHASE_NAMES[session.phase]}</b>{/if}
</div>

<style>
    .stamp {
        display: flex;
        flex: none;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 3px;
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
</style>

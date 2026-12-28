<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { PHASE_WORDS } from '$lib/words/landWords.js'
    import { requestWords } from '$lib/words/prompts.js'
    import AidButton from '../aid/AidButton.svelte'
    import Name from '../ui/Name.svelte'
    import PhaseStamp from './PhaseStamp.svelte'
    import PhaseTrack from './PhaseTrack.svelte'
    import Say from './Say.svelte'
    import Steps from './Steps.svelte'
    import UndoRedo from './UndoRedo.svelte'

    const session = getGameSession()

    const others = $derived(session.gameState.activePlayerIds)
    // While somebody waits for the others to reach the phase whose order is to be set again.
    const news = $derived(
        session.compact
            ? session.order.requests.map(({ phase }) => `New order for ${PHASE_WORDS[phase]}`)
            : requestWords(session)
    )
    const whose = $derived.by(() => {
        if (session.over) return 'End of game'
        if (session.acting) return ['Your turn', ...news].join('. ')
        return others.length === 1 ? undefined : 'Waiting'
    })
</script>

{#snippet say()}
    <div class="say">
        {#if !session.isViewingHistory}
            <span class="whose"
                >{#if whose}{whose}{:else}<Name playerId={others[0]} />’s turn{/if}</span
            >
        {/if}
        <Say />
    </div>
{/snippet}

<header class="head" class:slim={session.compact} class:looking={session.isViewingHistory}>
    {#if session.compact}
        {#if session.stepsInHead}<Steps />{/if}
        <div class="row">
            <PhaseStamp />
            {@render say()}
            {#if !session.isViewingHistory}<UndoRedo />{/if}
        </div>
    {:else}
        <PhaseTrack />
        {@render say()}
        <span class="when"
            >{#if session.isViewingHistory}<small>History</small>{/if}<b
                >{session.inSetup ? 'Setup' : `Turn ${session.gameState.turn}`}</b
            ></span
        >
        <UndoRedo />
        <AidButton />
    {/if}
</header>

<style>
    .head {
        position: relative;
        z-index: 2;
        display: flex;
        flex: none;
        align-items: center;
        min-height: 60px;
        padding-right: 10px;
        border-bottom: 2.5px solid var(--rb-ink);
        color: var(--rb-ink);
    }

    .head > :global(.track) {
        align-self: stretch;
    }

    .say {
        display: flex;
        flex: 1;
        flex-direction: column;
        justify-content: center;
        gap: 2px;
        min-width: 0;
        padding: 3px 14px 4px 18px;
    }

    .whose {
        overflow: hidden;
        font-size: 15px;
        font-weight: 700;
        line-height: 16px;
        text-overflow: ellipsis;
        white-space: nowrap;
        color: var(--rb-quiet);
    }

    .say > :global(p) {
        flex: none;
    }

    .when {
        display: grid;
        gap: 4px;
        padding-right: 14px;
        white-space: nowrap;
    }

    .when b {
        font: 900 19px/1 var(--rb-cut);
    }

    .when small {
        font-size: 15px;
        font-weight: 700;
        line-height: 1;
        color: var(--rb-quiet);
    }

    .slim {
        display: block;
        min-height: 0;
        padding: 0;
    }

    .row {
        display: flex;
        align-items: center;
        min-height: 60px;
        padding-right: 6px;
    }

    .row > :global(.stamp) {
        align-self: stretch;
    }

    .row .say {
        gap: 1px;
        padding: 3px 7px 4px 10px;
    }

    .row .whose {
        font-size: 14px;
        line-height: 15px;
    }

    .looking .say {
        padding-block: 2px;
    }
</style>

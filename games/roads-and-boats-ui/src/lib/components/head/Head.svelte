<script lang="ts">
    import { HistoryControls } from '@tabletop/frontend-components'
    import { MachineState } from '@tabletop/roads-and-boats'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Icon from '../ui/Icon.svelte'
    import Name from '../ui/Name.svelte'
    import PhaseTrack from './PhaseTrack.svelte'
    import Say from './Say.svelte'
    import UndoRedo from './UndoRedo.svelte'

    const session = getGameSession()

    const others = $derived(session.gameState.activePlayerIds)
    const whose = $derived.by(() => {
        if (session.isViewingHistory) return 'History'
        if (session.over) return 'End of game'
        if (session.acting) return 'Your turn'
        return others.length === 1 ? undefined : 'Waiting'
    })
    const inSetup = $derived(
        [MachineState.Auctioning, MachineState.ChoosingHomes].includes(session.machineState)
    )
    const when = $derived(inSetup ? 'Setup' : `Turn ${session.gameState.turn}`)
</script>

{#snippet turnOf()}
    {#if whose}{whose}{:else}<Name playerId={others[0]} />{/if}
{/snippet}

<header class="head" class:slim={session.compact}>
    {#if session.compact}
        {#if session.showsSteps}
            <div class="strip steps">
                <HistoryControls
                    enabledColor="text-[#fbf5e7]"
                    disabledColor="text-[#75695a]"
                    borderClass=""
                    height="h-[36px]"
                />
                {#if !session.isViewingHistory}
                    <button
                        type="button"
                        class="shut"
                        aria-label="Close the history buttons"
                        onclick={() => session.toggleSteps()}
                        ><Icon name="close" size={18} /></button
                    >
                {/if}
            </div>
        {:else}
            <button
                type="button"
                class="strip"
                aria-expanded="false"
                title="Look back"
                onclick={() => session.toggleSteps()}
            >
                <span class="whose">{@render turnOf()}</span>
                <PhaseTrack />
                <span class="when">{when}</span>
                <Icon name="open" size={16} weight={3.2} />
            </button>
        {/if}
        <div class="row">
            <Say />
            <UndoRedo />
        </div>
    {:else}
        <div class="track"><PhaseTrack /></div>
        <div class="say">
            <span class="whose">{@render turnOf()}</span>
            <Say />
        </div>
        <span class="when">{when}</span>
        <UndoRedo />
    {/if}
</header>

<style>
    .head {
        position: relative;
        z-index: 2;
        display: flex;
        flex: none;
        align-items: center;
        min-height: 58px;
        padding-right: 10px;
        border-bottom: 2.5px solid var(--rb-ink);
        color: var(--rb-ink);
    }

    .track {
        display: flex;
        align-self: stretch;
        background: var(--rb-ink);
    }

    .track > :global(.track) {
        align-items: stretch;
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

    .say .whose {
        font-size: 15px;
        line-height: 16px;
        color: var(--rb-quiet);
    }

    .say > :global(p) {
        flex: none;
    }

    .whose,
    .when {
        font-weight: 700;
        white-space: nowrap;
    }

    .when {
        font: 900 19px/1 var(--rb-cut);
    }

    .head:not(.slim) > .when {
        padding-right: 14px;
    }

    .slim {
        display: block;
        min-height: 0;
        padding: 0;
    }

    .strip {
        display: flex;
        align-items: center;
        gap: 9px;
        width: 100%;
        height: 32px;
        padding: 3px 9px 3px 10px;
        color: var(--rb-paper);
        background: var(--rb-ink);
        touch-action: manipulation;
    }

    .strip .whose {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        font-size: 16px;
        text-align: left;
        text-overflow: ellipsis;
    }

    .strip .when {
        font-size: 16px;
    }

    .strip > :global(.track) {
        align-self: stretch;
    }

    .strip:focus-visible {
        outline: 3px solid #fff;
        outline-offset: -4px;
    }

    .steps {
        gap: 0;
        height: 38px;
        padding: 0;
    }

    .steps > :global(:first-child) {
        flex: 1;
        min-width: 0;
    }

    .shut {
        display: grid;
        place-items: center;
        width: 42px;
        height: 100%;
        border-left: 2px solid #5d5044;
    }

    .row {
        display: flex;
        align-items: center;
        gap: 7px;
        min-height: 47px;
        padding: 3px 6px 3px 10px;
    }
</style>

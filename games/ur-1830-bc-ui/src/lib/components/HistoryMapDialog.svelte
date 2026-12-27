<script lang="ts">
    import { isCollectHarvests } from '@tabletop/ur-1830-bc'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { describeAction } from '$lib/utils/describe.js'
    import { MAP_FRAME } from '$lib/utils/hexGeometry.js'
    import { modal } from '$lib/utils/modal.js'
    import EditionMap from './board/EditionMap.svelte'
    import Entry from './history/Entry.svelte'
    import Harvest from './history/Harvest.svelte'
    import Who from './history/Who.svelte'

    // A moment of the history on the map as it stood just after it: the step said above, and
    // where it happened outlined. Opened from the history panel; Esc, Close or the backdrop
    // closes it.
    const session = getGameSession()
    const shown = $derived(session.historyMap)
    const harvest = $derived(shown?.actions.some(isCollectHarvests) ?? false)

    const RATIO = (MAP_FRAME.right - MAP_FRAME.left) / (MAP_FRAME.bottom - MAP_FRAME.top)
    const nameOf = (playerId: string) => session.nameOf(playerId)
</script>

{#if shown}
    <dialog
        class="history-map"
        aria-label="The map after this step"
        style:--map-ratio={RATIO}
        style:--above-map={harvest ? '190px' : '80px'}
        {@attach modal}
        onclose={() => session.closeHistoryMap()}
        onclick={(event) => {
            if (event.target === event.currentTarget) session.closeHistoryMap()
        }}
    >
        <header>
            <div class="step">
                {#if harvest}
                    <Harvest actions={shown.actions} />
                {:else}
                    {#each shown.actions as action (action.id)}
                        <p class="line">
                            {#if action.playerId}<Who playerId={action.playerId} />{' '}{/if}
                            <Entry
                                {action}
                                text={describeAction(action, nameOf, { actor: action.playerId })}
                                kingdomId={shown.kingdomId}
                            />
                        </p>
                    {/each}
                {/if}
            </div>
            <button type="button" class="ur-button" onclick={() => session.closeHistoryMap()}
                >Close</button
            >
        </header>
        <div class="map">
            <EditionMap
                gameState={shown.state}
                colorOf={(playerId) => session.colors.getPlayerColor(playerId)}
                {nameOf}
                trace={shown.trace}
                traceCanals={shown.canals}
                still
            />
        </div>
    </dialog>
{/if}

<style>
    /* As wide as the map can be drawn whole under the step. */
    .history-map {
        width: min(100vw - 16px, (100dvh - var(--above-map)) * var(--map-ratio), 1100px);
        max-width: none;
        max-height: none;
        margin: auto;
        padding: 0;
        overflow: hidden;
        border: 2px solid var(--ur-bitumen);
        border-radius: 10px;
        background: var(--ur-shell);
        color: var(--ur-bitumen);
        font-size: 13px;
    }
    .history-map::backdrop {
        background: rgb(20 12 8 / 0.72);
    }
    header {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 12px;
        padding: 8px 10px;
    }
    .step {
        flex: 1;
        min-width: 0;
    }
    .line {
        margin: 0;
        line-height: 21px;
    }
    .map {
        background: #3e2419;
    }
    .map :global(svg.edition-map) {
        display: block;
        width: 100%;
        height: auto;
    }
</style>

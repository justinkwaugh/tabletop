<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { storyText, actionStory } from '$lib/utils/describe.js'
    import { modal } from '$lib/utils/modal.js'
    import BoardSnapshot from './board/BoardSnapshot.svelte'
    import { boardSize } from './board/Board.svelte'
    import ActionLine from './cards/ActionLine.svelte'

    const session = getGameSession()
    const shown = $derived(session.historyMap)
</script>

{#if shown}
    {@const size = boardSize(shown.state.players.length)}
    {@const story = actionStory(shown.action)}
    <dialog
        class="history-map gz-table"
        aria-label="The map at this step"
        data-testid="gz-history-map"
        style:--map-ratio={size.width / size.height}
        {@attach modal}
        onclose={() => session.closeHistoryMap()}
        onclick={(event) => {
            if (event.target === event.currentTarget) session.closeHistoryMap()
        }}
    >
        <div class="sheet">
            <header>
                <p class="step"><ActionLine action={shown.action} /></p>
                <button
                    type="button"
                    class="gz-button quiet"
                    onclick={() => session.closeHistoryMap()}>Close</button
                >
            </header>
            <div class="gz-frieze"></div>
            <div class="map">
                <BoardSnapshot
                    state={shown.state}
                    pieces={shown.pieces}
                    label={story
                        ? `The map after this step: ${storyText(story, (id) => session.nameOf(id))}`
                        : 'The map after this step'}
                />
            </div>
        </div>
    </dialog>
{/if}

<style>
    /* As wide as the map can be drawn whole under the heading. */
    .history-map {
        width: min(100vw - 16px, (100dvh - 110px) * var(--map-ratio));
        max-width: none;
        max-height: none;
        margin: auto;
        padding: 0;
        border: 2px solid var(--gz-ochre);
        border-radius: 10px;
        background: var(--gz-earth);
        color: var(--gz-bone);
        overflow: hidden;
    }
    .history-map::backdrop {
        background: rgb(10 7 5 / 0.72);
    }
    .sheet {
        display: flex;
        flex-direction: column;
    }
    header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        min-height: 48px;
        padding: 6px 10px;
    }
    .step {
        margin: 0;
        font-size: 14px;
        line-height: 1.35;
    }
    .map {
        aspect-ratio: var(--map-ratio);
    }
</style>

<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { modal } from '$lib/utils/modal.js'
    import MonumentLevels from './MonumentLevels.svelte'
    import RoundSteps from './RoundSteps.svelte'

    const session = getGameSession()
    const gameState = $derived(session.gameState)
    const round = $derived(gameState.rounds.series.length)
</script>

{#if session.aidOpen}
    <dialog
        class="aid gz-table"
        aria-label="Player aid"
        data-testid="gz-aid"
        {@attach modal}
        onclose={() => (session.aidOpen = false)}
        onclick={(event) => {
            if (event.target === event.currentTarget) session.aidOpen = false
        }}
    >
        <div class="sheet">
            <header>
                <h2 class="gz-display">Player aid</h2>
                <button
                    type="button"
                    class="gz-button quiet"
                    onclick={() => (session.aidOpen = false)}>Close</button
                >
            </header>
            <div class="gz-frieze"></div>
            <div class="body">
                <RoundSteps {round} machineState={gameState.machineState} />
                <MonumentLevels />
            </div>
        </div>
    </dialog>
{/if}

<style>
    .aid {
        width: min(1000px, 100vw - 16px);
        max-width: none;
        max-height: calc(100dvh - 24px);
        margin: auto;
        padding: 0;
        border: 2px solid var(--gz-ochre);
        border-radius: 10px;
        background: var(--gz-earth);
        color: var(--gz-bone);
        overflow: hidden;
    }
    .aid::backdrop {
        background: rgb(10 7 5 / 0.72);
    }
    .sheet {
        display: flex;
        flex-direction: column;
        max-height: calc(100dvh - 28px);
    }
    header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 8px 12px;
    }
    h2 {
        margin: 0;
        font-size: 22px;
        color: var(--gz-ochre);
    }
    .body {
        display: grid;
        grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
        align-items: start;
        gap: 12px;
        min-height: 0;
        padding: 12px;
        overflow-y: auto;
    }
    @media (max-width: 639px) {
        .body {
            grid-template-columns: minmax(0, 1fr);
            justify-items: center;
            gap: 8px;
            padding: 8px;
        }
        .body :global(svg) {
            max-width: 340px;
        }
    }
</style>

<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { modal } from '$lib/utils/modal.js'
    import CardsList from './CardsList.svelte'

    const session = getGameSession()
</script>

{#if session.cardsOpen}
    <dialog
        class="cards gz-table"
        aria-label="Cards"
        data-testid="gz-cards"
        {@attach modal}
        onclose={() => (session.cardsOpen = false)}
        onclick={(event) => {
            if (event.target === event.currentTarget) session.cardsOpen = false
        }}
    >
        <div class="sheet">
            <header>
                <h2 class="gz-display">Cards</h2>
                <button
                    type="button"
                    class="gz-button quiet"
                    onclick={() => (session.cardsOpen = false)}>Close</button
                >
            </header>
            <div class="gz-frieze"></div>
            <div class="body">
                <CardsList />
            </div>
        </div>
    </dialog>
{/if}

<style>
    .cards {
        width: min(920px, 100vw - 16px);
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
    .cards::backdrop {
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
        flex: 1 1 auto;
        min-height: 0;
        padding: 2px 12px 14px;
        overflow-y: auto;
    }
</style>

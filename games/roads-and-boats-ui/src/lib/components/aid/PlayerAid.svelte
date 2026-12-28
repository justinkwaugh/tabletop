<script lang="ts">
    import { rulesInPlay } from '$lib/aid/rulesInPlay.js'
    import { AID_TABS, type AidTab } from '$lib/aid/tabs.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Icon from '../ui/Icon.svelte'
    import { modal } from '../ui/modal.js'
    import BuildingsPage from './BuildingsPage.svelte'
    import ModulesPage from './ModulesPage.svelte'
    import TransportPage from './TransportPage.svelte'
    import TurnPage from './TurnPage.svelte'

    const session = getGameSession()

    const extras = $derived(rulesInPlay(session.gameState))
    const tabs: AidTab[] = $derived([
        'buildings',
        'transport',
        'turn',
        ...(extras.length > 0 ? (['modules'] satisfies AidTab[]) : [])
    ])
    const tab = $derived(tabs.includes(session.aidTab) ? session.aidTab : 'buildings')

    function close() {
        session.isAidOpen = false
    }
</script>

{#if session.isAidOpen}
    <dialog
        aria-label="Player aid"
        {@attach modal}
        onclose={close}
        onclick={({ target, currentTarget }) => target === currentTarget && close()}
    >
        <div class="sheet">
            <header>
                <h2>Player aid</h2>
                <div class="tabs" role="group" aria-label="Pages">
                    {#each tabs as page (page)}
                        <button
                            type="button"
                            aria-pressed={page === tab}
                            onclick={() => (session.aidTab = page)}>{AID_TABS[page]}</button
                        >
                    {/each}
                </div>
                <button type="button" class="rb-button close" aria-label="Close" onclick={close}
                    ><Icon name="close" size={18} /></button
                >
            </header>
            {#key tab}
                <div class="body">
                    {#if tab === 'buildings'}<BuildingsPage />
                    {:else if tab === 'transport'}<TransportPage />
                    {:else if tab === 'turn'}<TurnPage />
                    {:else}<ModulesPage {extras} />{/if}
                </div>
            {/key}
        </div>
    </dialog>
{/if}

<style>
    dialog {
        width: min(860px, 100vw - 12px);
        max-width: none;
        height: min(800px, 100dvh - 24px);
        max-height: none;
        margin: auto;
        padding: 0;
        overflow: hidden;
        border: 2.5px solid var(--rb-ink);
        border-radius: 5px;
        color: var(--rb-ink);
        background: var(--rb-paper);
    }

    dialog::backdrop {
        background: rgb(29 23 19 / 62%);
    }

    .sheet {
        display: flex;
        flex-direction: column;
        height: 100%;
    }

    header {
        display: grid;
        flex: none;
        grid-template-columns: auto minmax(0, 1fr) auto;
        gap: 0 22px;
        align-items: center;
        padding: 8px 8px 8px 16px;
        border-bottom: 2.5px solid var(--rb-ink);
        background: var(--rb-cardboard);
    }

    h2 {
        margin: 0;
        font: 900 24px/1 var(--rb-cut);
    }

    .tabs {
        display: flex;
        justify-self: start;
        border: 2px solid var(--rb-ink);
        border-radius: 4px;
        overflow: hidden;
        background: var(--rb-paper);
    }

    .tabs button {
        min-height: 40px;
        padding: 0 15px;
        font-size: 16px;
        font-weight: 700;
        line-height: 1;
        white-space: nowrap;
        touch-action: manipulation;
    }

    .tabs button + button {
        border-left: 2px solid var(--rb-ink);
    }

    .tabs [aria-pressed='true'] {
        color: var(--rb-paper);
        background: var(--rb-ink);
    }

    .tabs button:focus-visible {
        outline: 3px solid var(--rb-quiet);
        outline-offset: -4px;
    }

    .close {
        width: 44px;
        padding: 0;
    }

    .body {
        flex: 1;
        min-height: 0;
        padding: 16px 18px 20px;
        overflow: hidden auto;
        overscroll-behavior: contain;
    }

    @media (width < 640px) {
        header {
            grid-template-columns: minmax(0, 1fr) auto;
            gap: 7px;
            padding: 6px 6px 7px;
        }

        h2 {
            padding-left: 7px;
        }

        .tabs {
            grid-row: 2;
            grid-column: 1 / -1;
            justify-self: stretch;
        }

        .tabs button {
            flex: 1 1 auto;
            padding: 0 5px;
            font-size: 15px;
        }

        .body {
            padding: 13px 13px 18px;
        }
    }
</style>

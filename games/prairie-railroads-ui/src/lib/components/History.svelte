<script lang="ts">
    import type { Attachment } from 'svelte/attachments'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { actionResults } from '$lib/utils/describeAction.js'
    import { CalledGameDescription } from '@tabletop/frontend-components'
    import {
        entryActions,
        historyEntries,
        type HistoryEntry,
        type HistoryOffering,
        type HistoryTurn
    } from '$lib/utils/history.js'
    import ActionDescription from './ActionDescription.svelte'
    import Description from './Description.svelte'
    import RailroadBadge from './RailroadBadge.svelte'

    const gameSession = getGameSession()

    // Oldest first, as play went; the list opens at its end, on the latest turn.
    const entries = $derived(
        historyEntries(gameSession.actions.toSorted((a, b) => (a.index ?? 0) - (b.index ?? 0)))
    )
    // The action behind the state on screen, published with that state.
    const shownActionId = $derived(
        gameSession.isViewingHistory ? gameSession.currentAction?.id : undefined
    )

    function isShown(entry: HistoryEntry): boolean {
        return (
            shownActionId !== undefined &&
            entryActions(entry).some((action) => action.id === shownActionId)
        )
    }

    async function jumpTo(entry: HistoryEntry) {
        const index = entryActions(entry).at(-1)?.index
        if (index !== undefined) {
            await gameSession.history.goToActionIndex(index)
        }
    }

    function onKey(event: KeyboardEvent, entry: HistoryEntry) {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            void jumpTo(entry)
        }
    }

    // Scrolls the tab's own scroller to the latest entry when the list opens or grows.
    const openAtEnd: Attachment<HTMLElement> = (node) => {
        void entries.length
        let scroller = node.parentElement
        while (scroller && !['auto', 'scroll'].includes(getComputedStyle(scroller).overflowY)) {
            scroller = scroller.parentElement
        }
        if (scroller && !gameSession.isViewingHistory) {
            scroller.scrollTop = scroller.scrollHeight
        }
    }
</script>

<div class="history" {@attach openAtEnd}>
    {#each entries as entry (entry.key)}
        {#if entry.kind === 'call'}
            <section class="entry call">
                <p><CalledGameDescription action={entry.action} /></p>
            </section>
        {:else}
            {@render played(entry)}
        {/if}
    {/each}
</div>

{#snippet played(entry: HistoryTurn | HistoryOffering)}
    <section
        class="entry"
        class:shown={isShown(entry)}
        style:--seat={entry.kind === 'turn'
            ? gameSession.colors.getPlayerUiColor(entry.playerId)
            : 'var(--pr-line)'}
    >
        <div
            class="head"
            role="button"
            tabindex="0"
            aria-label={entry.kind === 'turn'
                ? `Show ${gameSession.getPlayerName(entry.playerId)}’s turn`
                : 'Show this initial offering'}
            onclick={() => jumpTo(entry)}
            onkeydown={(event) => onKey(event, entry)}
        >
            {#if entry.kind === 'turn'}
                <span class="name">{gameSession.getPlayerName(entry.playerId)}</span>
            {:else}
                <span class="name">Initial offering</span>
                {#if entry.railroadId}<RailroadBadge railroadId={entry.railroadId} />{/if}
            {/if}
        </div>
        <ul>
            {#each entry.actions as action (action.id)}
                <li>
                    <ActionDescription {action} />
                </li>
                {#each actionResults(action) as result, index (index)}
                    <li class="result"><Description description={result} /></li>
                {/each}
            {/each}
        </ul>
    </section>
{/snippet}

<style>
    .history {
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding-bottom: 8px;
        color: var(--pr-ink);
        font-size: 13px;
    }

    .entry {
        border: 1.5px solid var(--pr-line);
        border-left: 5px solid var(--seat);
        border-radius: 8px;
        padding: 6px 10px 8px;
        background: var(--pr-panel);
    }

    .entry.shown {
        border-color: var(--pr-ink);
        border-left-color: var(--seat);
        border-width: 2.5px 2.5px 2.5px 5px;
    }

    .call p {
        margin: 0;
        font-weight: 700;
    }

    .head {
        display: flex;
        align-items: center;
        gap: 6px;
        min-height: 24px;
        cursor: pointer;
    }

    .name {
        font-weight: 800;
        letter-spacing: 0.06em;
        text-transform: uppercase;
    }

    ul {
        margin: 2px 0 0;
        padding-left: 16px;
        list-style: disc;
    }

    li {
        line-height: 1.7;
    }

    .result {
        list-style: none;
        color: var(--pr-ink-soft);
    }

    /* A heading is a tap target on a phone. */
    @media (max-width: 639px) {
        .head {
            min-height: 34px;
        }
    }
</style>

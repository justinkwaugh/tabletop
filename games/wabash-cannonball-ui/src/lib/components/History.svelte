<script lang="ts">
    import type { Attachment } from 'svelte/attachments'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import {
        dividendsTitle,
        entryActions,
        historyEntries,
        type HistoryEntry
    } from '$lib/utils/history.js'
    import { waitingLine } from '$lib/utils/waiting.js'
    import ActionLines from './ActionLines.svelte'
    import RailroadBadge from './RailroadBadge.svelte'
    import SeatName from './SeatName.svelte'

    const gameSession = getGameSession()

    // Oldest first, as play went; the list opens at its end, on the latest turn.
    const entries = $derived(
        historyEntries(gameSession.actions.toSorted((a, b) => (a.index ?? 0) - (b.index ?? 0)))
    )
    // The action behind the state on screen, published with that state.
    const shownActionId = $derived(
        gameSession.isViewingHistory ? gameSession.currentAction?.id : undefined
    )
    const pending = $derived(
        gameSession.isViewingHistory
            ? undefined
            : waitingLine(gameSession.gameState, (playerId) => gameSession.getPlayerName(playerId))
    )

    function isShown(entry: HistoryEntry): boolean {
        return (
            shownActionId !== undefined &&
            entryActions(entry).some((action) => action.id === shownActionId)
        )
    }

    function seatColour(entry: HistoryEntry): string {
        return entry.kind === 'turn'
            ? gameSession.colors.getPlayerUiColor(entry.playerId)
            : 'var(--wc-line)'
    }

    function label(entry: HistoryEntry): string {
        switch (entry.kind) {
            case 'turn':
                return `Show ${gameSession.getPlayerName(entry.playerId)}’s ${entry.decision}`
            case 'auction':
                return 'Show this initial auction'
            case 'dividends':
                return `Show ${dividendsTitle(entry.round)}`
            case 'call':
                return 'Show the end of the game'
        }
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
        <section
            class="entry"
            class:shown={isShown(entry)}
            class:dividends={entry.kind === 'dividends'}
            style:--seat={seatColour(entry)}
        >
            <div
                class="head"
                role="button"
                tabindex="0"
                aria-label={label(entry)}
                onclick={() => jumpTo(entry)}
                onkeydown={(event) => onKey(event, entry)}
            >
                {#if entry.kind === 'turn'}
                    <SeatName playerId={entry.playerId} /><span>· {entry.decision}</span>
                {:else if entry.kind === 'auction'}
                    <span>Initial auction</span><RailroadBadge railroadId={entry.railroadId} />
                {:else if entry.kind === 'dividends'}
                    <span>{dividendsTitle(entry.round)}</span>
                {:else}
                    <span>Game called</span>
                {/if}
            </div>
            <div class="lines">
                <ActionLines
                    actions={entryActions(entry)}
                    resultsOnly={entry.kind === 'dividends'}
                />
            </div>
        </section>
    {/each}
    {#if pending}
        <p class="pending">{pending}</p>
    {/if}
</div>

<style>
    .history {
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding-bottom: 8px;
        color: var(--wc-ink);
        font-size: 13px;
    }

    .entry {
        border: 1px solid var(--wc-rule);
        border-left: 5px solid var(--seat);
        border-radius: 2px;
        padding: 5px 10px 7px;
        background: var(--wc-panel);
    }

    .entry.dividends {
        background: var(--wc-pill);
    }

    .entry.shown {
        border-color: var(--wc-ink);
        border-left-color: var(--seat);
        border-width: 2.5px 2.5px 2.5px 5px;
    }

    .head {
        display: flex;
        align-items: center;
        gap: 6px;
        min-height: 26px;
        font-size: 14px;
        font-weight: 700;
        cursor: pointer;
    }

    /* On cream of its own, since it sits on the table's green. */
    .pending {
        margin: 0;
        border: 1px solid var(--wc-rule);
        border-radius: 2px;
        padding: 6px 10px;
        background: var(--wc-panel);
        color: var(--wc-muted);
        font-weight: 600;
    }

    /* A heading is a tap target on a phone. */
    @media (max-width: 639px) {
        .head {
            min-height: 34px;
        }
    }
</style>

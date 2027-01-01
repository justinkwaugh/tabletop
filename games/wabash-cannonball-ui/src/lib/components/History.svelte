<script lang="ts">
    import type { Attachment } from 'svelte/attachments'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import {
        dividendsTitle,
        entryActions,
        historyEntries,
        type HistoryEntry
    } from '$lib/utils/history.js'
    import { Decision } from '@tabletop/wabash-cannonball'
    import ActionLines from './ActionLines.svelte'
    import ExpansionLines from './ExpansionLines.svelte'
    import RailroadBadge from './RailroadBadge.svelte'
    import SeatName from './SeatName.svelte'

    const gameSession = getGameSession()

    // Oldest first, as play went; the list opens at its end, on the latest turn.
    const game = $derived(gameSession.actions.toSorted((a, b) => (a.index ?? 0) - (b.index ?? 0)))
    const entries = $derived(historyEntries(game))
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

    function seatColour(entry: HistoryEntry): string {
        return entry.kind === 'turn'
            ? gameSession.colors.getPlayerUiColor(entry.playerId)
            : entry.kind === 'dividends'
              ? 'var(--wc-gold)'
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
                    <SeatName playerId={entry.playerId} /><span class="what">{entry.decision}</span>
                {:else if entry.kind === 'auction'}
                    <span>Initial auction</span><span class="what"
                        ><RailroadBadge railroadId={entry.railroadId} /></span
                    >
                {:else if entry.kind === 'dividends'}
                    <span>{dividendsTitle(entry.round)}</span>
                {:else}
                    <span>Game called</span>
                {/if}
            </div>
            <div class="lines">
                {#if entry.kind === 'turn' && entry.decision === Decision.Expansion}
                    <ExpansionLines actions={entryActions(entry)} {game} />
                {:else}
                    <ActionLines
                        actions={entryActions(entry)}
                        resultsOnly={entry.kind === 'dividends'}
                        actor={entry.kind === 'turn' ? entry.playerId : undefined}
                    />
                {/if}
            </div>
        </section>
    {/each}
</div>

<style>
    /* Flat cards, the seat's colour down the left edge as on the player cards. */
    .history {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding-bottom: 8px;
        color: var(--wc-ink);
        font-size: 13.5px;
    }

    .entry {
        padding: 8px 12px 9px 16px;
        border-radius: var(--wc-radius);
        background: var(--wc-panel);
        box-shadow: inset 4px 0 0 var(--seat);
    }

    /* A round's dividends keep the panel's cream, so their muted lines read at AA, and carry a
       gold edge where a turn carries its seat's colour. */

    /* The entry behind the state on the table, in History View. */
    .entry.shown {
        box-shadow:
            inset 4px 0 0 var(--seat),
            inset 0 0 0 2px var(--wc-ink);
    }

    /* The entry's heading: the seat, or the round, and what it was, over a hairline. */
    .head {
        display: flex;
        gap: 8px;
        align-items: baseline;
        justify-content: space-between;
        min-height: 24px;
        margin-bottom: 4px;
        padding-bottom: 4px;
        border-bottom: 1px solid var(--wc-line);
        font-size: 14.5px;
        font-weight: 650;
        cursor: pointer;
    }

    .what {
        color: var(--wc-muted);
        font-size: 13px;
        font-weight: 500;
    }

    /* A heading is a tap target on a phone. */
    @media (max-width: 639px) {
        .head {
            min-height: 34px;
            align-items: center;
        }
    }
</style>

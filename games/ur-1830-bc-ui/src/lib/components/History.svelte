<script lang="ts">
    import type { Attachment } from 'svelte/attachments'
    import type { GameAction } from '@tabletop/common'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { isGrantPrimogeniture, isRaisePrices } from '@tabletop/ur-1830-bc'
    import { describeAction } from '$lib/utils/describe.js'

    const session = getGameSession()

    type Line = { action: GameAction; text: string }

    // The scribe's record, oldest first: each line a thing that happened, by round.
    const rounds = $derived.by(() => {
        const sorted = session.actions.toSorted((a, b) => (a.index ?? 0) - (b.index ?? 0))
        const groups: { round: number; lines: Line[] }[] = []
        // A round starts once primogeniture is granted, and the next once prices rise.
        let round = 0
        for (const action of sorted) {
            const text = describeAction(action, (playerId) => session.nameOf(playerId))
            const starts = isGrantPrimogeniture(action) || isRaisePrices(action)
            if (!text) {
                if (starts) round += 1
                continue
            }
            let group = groups.at(-1)
            if (!group || group.round !== round) {
                group = { round, lines: [] }
                groups.push(group)
            }
            group.lines.push({ action, text })
            if (starts) round += 1
        }
        return groups
    })

    const shownId = $derived(session.isViewingHistory ? session.currentAction?.id : undefined)

    async function jumpTo(action: GameAction) {
        if (action.index !== undefined) await session.history.goToActionIndex(action.index)
    }

    const openAtEnd: Attachment<HTMLElement> = (node) => {
        void rounds.length
        let scroller = node.parentElement
        while (scroller && !['auto', 'scroll'].includes(getComputedStyle(scroller).overflowY)) {
            scroller = scroller.parentElement
        }
        if (scroller && !session.isViewingHistory) scroller.scrollTop = scroller.scrollHeight
    }
</script>

<div class="history" {@attach openAtEnd}>
    {#each rounds as group (group.round)}
        <section class="round">
            <h3>{group.round === 0 ? 'Dividing the nations' : `Round ${group.round}`}</h3>
            {#each group.lines as line (line.action.id)}
                <button
                    type="button"
                    class="line"
                    class:shown={line.action.id === shownId}
                    class:seated={line.action.playerId !== undefined}
                    style:--seat={line.action.playerId
                        ? session.colors.getPlayerUiColor(line.action.playerId)
                        : undefined}
                    onclick={() => jumpTo(line.action)}>{line.text}</button
                >
            {/each}
        </section>
    {/each}
</div>

<style>
    .history {
        display: flex;
        flex-direction: column;
        gap: 10px;
        padding-bottom: 8px;
    }
    .round {
        padding: 6px 10px 8px;
        border-radius: 8px;
        background: var(--ur-shell);
        color: var(--ur-bitumen);
    }
    h3 {
        margin: 0 0 4px;
        padding-bottom: 3px;
        border-bottom: 1px solid color-mix(in srgb, var(--ur-bitumen) 30%, transparent);
        font-family: 'Ur Cinzel', serif;
        font-size: 14px;
        font-weight: 800;
    }
    .line {
        display: block;
        width: 100%;
        padding: 2px 6px;
        text-align: left;
        font-size: 13px;
        line-height: 1.35;
    }
    /* The acting player's colour, as a small dot before the line, edged in ink like the markers */
    .line::before {
        content: '';
        display: inline-block;
        box-sizing: border-box;
        width: 9px;
        height: 9px;
        margin-right: 6px;
        border-radius: 50%;
        vertical-align: 0.05em;
    }
    .line.seated::before {
        border: 1px solid var(--ur-bitumen);
        background: var(--seat);
    }
    .line:hover {
        background: color-mix(in srgb, var(--ur-clay) 50%, transparent);
    }
    .line.shown {
        outline: 2px solid var(--ur-bitumen);
    }
</style>

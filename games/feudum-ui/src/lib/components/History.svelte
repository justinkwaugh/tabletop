<script lang="ts">
    import { tick } from 'svelte'
    import { fade } from 'svelte/transition'
    import { quartIn } from 'svelte/easing'
    import { innerHeight } from 'svelte/reactivity/window'
    import { gameCallOf, type GameAction, type Point } from '@tabletop/common'
    import { isScoreGame } from '@tabletop/feudum'
    import { createTimeAgo } from '@tabletop/frontend-components'
    import EntryMark from './history/EntryMark.svelte'
    import HistoryRow from './history/HistoryRow.svelte'
    import PartPicture from './history/PartPicture.svelte'
    import LogPlayerName from './LogPlayerName.svelte'
    import ScrollPoint from './table/ScrollPoint.svelte'
    import { openingOrder } from '$lib/model/historyLines.js'
    import { LogFill } from '$lib/model/logFill.svelte.js'
    import { MomentNames } from '$lib/model/moments.svelte.js'
    import { PhoneLayout } from '$lib/model/phoneLayout.svelte.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import {
        isHistoryGroup,
        type HistoryDivider,
        type HistoryEntry,
        type HistoryGroup
    } from '$lib/utils/actionAggregator.js'
    import { slideListAway, slideListIn, watchListAway } from '$lib/utils/playersList.js'
    import { crossesEdge } from '$lib/utils/pointerEdge.js'
    import { isFocusLost } from '$lib/utils/heldFocus.js'

    const uid = $props.id()

    const timeAgo = createTimeAgo()
    const layout = new PhoneLayout()

    const DeskSize = 26
    const PhoneSize = 28

    let gameSession = getGameSession()
    let log = $derived(gameSession.historyLog)
    let scroller: HTMLDivElement | undefined = $state()
    let size = $derived(layout.phone ? PhoneSize : DeskSize)

    let entries = $derived(log.entries.toReversed())
    // Drawn without a window, as a server does, the log is whole at once.
    const fill = new LogFill(
        gameSession.historyLog.entries.length,
        innerHeight.current ?? Number.POSITIVE_INFINITY
    )
    let parts = $derived(fill.partsOf(entries.length))
    let filling = $derived(parts.filling)
    let missing = $derived(entries.length - parts.newest - parts.oldest)
    let shown = $derived(missing > 0 ? entries.toSpliced(parts.newest, missing) : entries)
    let started = $derived(missing === 0 || parts.oldest > 0)
    let appearing = $derived({
        duration: layout.reducedMotion || filling ? 0 : 200,
        easing: quartIn
    })
    let opening = $derived(
        openingOrder(gameSession.actions, gameSession.gameState.turnManager.turnOrder)
    )

    let openingName = $derived(
        `The game was started. Turn order: ${opening.map((id) => gameSession.getPlayerName(id)).join(', ')}`
    )

    let away = $state(false)
    let leaving = false

    function when(group: HistoryGroup): string {
        const at = group.actions.findLast(({ createdAt }) => createdAt)?.createdAt
        return at ? timeAgo.format(at) : ''
    }

    function nameOf({ actions }: HistoryGroup, unshown: readonly GameAction[]): string {
        return [
            ...(actions.some((action) => isScoreGame(action) || gameCallOf(action))
                ? ['The game has ended']
                : []),
            ...unshown.map((action) => gameSession.actionName(action, log.viewerId))
        ].join('. ')
    }

    const { moments, stepMarking } = gameSession
    /** The list moves under a mouse that rests there, which points at nothing. */
    let pressedAt: Point | undefined
    let focusReturns = false

    function pointAt(
        {
            currentTarget: drawn,
            pointerType,
            clientX: x,
            clientY: y
        }: PointerEvent & { currentTarget: HTMLElement },
        entryId: string
    ) {
        const rests = pressedAt?.x === x && pressedAt.y === y
        if (pointerType === 'mouse' && !rests) {
            pressedAt = undefined
            stepMarking.pointAt(entryId, drawn)
        }
    }

    function leaveOut(event: PointerEvent, entryId: string) {
        if (crossesEdge(event)) {
            stepMarking.leave(entryId)
        }
    }

    function focusOn(
        { currentTarget: drawn, target }: FocusEvent & { currentTarget: HTMLElement },
        entryId: string
    ) {
        if (!focusReturns && target instanceof Element && target.matches(':focus-visible')) {
            stepMarking.pointAt(entryId, drawn)
        }
    }

    async function onceAway(
        {
            currentTarget: pressed,
            detail,
            clientX: x,
            clientY: y
        }: MouseEvent & { currentTarget: HTMLButtonElement },
        act: () => Promise<void>
    ) {
        // A double click's second falls on whatever the first brought under the pointer.
        if (leaving || detail > 1) {
            return
        }
        pressedAt = { x, y }
        stepMarking.leave()
        if (layout.upright) {
            leaving = true
            try {
                await slideListAway(pressed, layout.reducedMotion)
            } finally {
                leaving = false
            }
        }
        await act()
        if (detail === 0) {
            await keepFocus(pressed)
        }
    }

    /**
     * Disabled while the table is busy, a button pressed by the keyboard loses its focus to the
     * page.
     */
    async function keepFocus(pressed: HTMLButtonElement) {
        await tick()
        while (pressed.isConnected && pressed.disabled) {
            await new Promise(requestAnimationFrame)
        }
        if (isFocusLost(pressed)) {
            focusReturns = true
            pressed.focus({ preventScroll: true })
            focusReturns = false
        }
    }

    function openMoment(
        { detail, clientX: x, clientY: y }: MouseEvent,
        { id }: Pick<HistoryEntry, 'id'>
    ) {
        if (detail < 2) {
            pressedAt = { x, y }
            stepMarking.leave()
            moments.open({ id }, (entryId) => void backAt(entryId))
        }
    }

    async function backAt(entryId: string) {
        await tick()
        const last = scroller?.querySelector<HTMLElement>(`#${CSS.escape(`${uid}-${entryId}`)}`)
        if (last) {
            focusReturns = true
            last.focus({ preventScroll: true })
            focusReturns = false
            last.scrollIntoView({ block: 'nearest' })
        }
    }
</script>

{#snippet ruled(entry: HistoryDivider, id?: string)}
    <span class="rule"></span>
    <span class="sign" {id}><EntryMark {entry} /></span>
    <span class="rule"></span>
{/snippet}

{#snippet dot(playerId?: string)}
    <span
        class="dot"
        style:background={playerId ? gameSession.paintOf(playerId).fill : undefined}
        data-history-dot={playerId ?? ''}
    ></span>
{/snippet}

<div
    class="relative rounded-lg border border-feudum-frame p-2 h-full flex flex-col justify-start items-start overflow-hidden min-h-[300px] bg-feudum-surface-raised"
    {@attach layout.upright && ((panel) => watchListAway(panel, (gone) => (away = gone)))}
    {@attach () => fill.run(entries.length)}
>
    <div
        class="overflow-auto h-full self-stretch -mr-2 pr-2"
        bind:this={scroller}
        data-history-list
    >
        <ol class="log" class:back={gameSession.isViewingHistory}>
            {#each shown as entry (entry.id)}
                {#if isHistoryGroup(entry)}
                    {@const { lines, unshown } = log.rowsOf(entry)}
                    {@const name = nameOf(entry, unshown)}
                    {@const id = `${uid}-${entry.id}`}
                    {@const here = log.markedId === entry.id}
                    <li class="entry" in:fade={appearing}>
                        {@render dot(entry.kind === 'turn' ? entry.playerId : undefined)}
                        <section
                            id="{id}-entry"
                            class="pressed"
                            role={name ? 'group' : undefined}
                            aria-label={name || undefined}
                            data-history-entry={entry.kind}
                            data-first-index={entry.firstIndex}
                            data-last-index={entry.lastIndex}
                            data-replaying={log.replayingEntryId === entry.id ? '' : undefined}
                            onpointermove={(event) => pointAt(event, entry.id)}
                            onpointerout={(event) => leaveOut(event, entry.id)}
                            onfocusin={(event) => focusOn(event, entry.id)}
                            onfocusout={() => stepMarking.leave(entry.id)}
                        >
                            <button
                                type="button"
                                {id}
                                class="body"
                                aria-label="Show {MomentNames[entry.kind]}"
                                aria-labelledby="{id}{name ? ` ${id}-entry` : ''} {id}-rows"
                                aria-current={here ? 'step' : undefined}
                                data-history-opens={entry.jumpIndex}
                                data-history-here={here ? '' : undefined}
                                disabled={!moments.available}
                                onclick={(event) => openMoment(event, entry)}
                            >
                                <span class="head">
                                    {#if entry.kind === 'turn' && entry.playerId}
                                        <span class="name" data-history-name>
                                            <LogPlayerName
                                                playerId={entry.playerId}
                                                viewerId={log.viewerId}
                                            />
                                        </span>
                                    {/if}
                                    <span class="time">{when(entry)}</span>
                                </span>
                                <span class="lines" id="{id}-rows">
                                    {#each lines as line (line.id)}
                                        <HistoryRow {line} viewerId={log.viewerId} {size} />
                                    {/each}
                                </span>
                            </button>
                            {#if entry.replays}
                                <button
                                    type="button"
                                    class="replay"
                                    data-history-replay
                                    aria-label="Replay this on the board"
                                    title="Replay this on the board"
                                    disabled={!log.available}
                                    onclick={(event) => onceAway(event, () => log.replay(entry))}
                                >
                                    <svg
                                        width="14"
                                        height="14"
                                        viewBox="0 0 14 14"
                                        aria-hidden="true"
                                    >
                                        <path d="M3 1.5 L12 7 L3 12.5 Z" fill="currentColor"></path>
                                    </svg>
                                </button>
                            {/if}
                        </section>
                    </li>
                {:else}
                    <li class="divider" in:fade={appearing} data-history-divider={entry.kind}>
                        {#if entry.kind === 'round'}
                            {@const id = `${uid}-${entry.id}`}
                            {@const here = log.markedId === entry.id}
                            <button
                                type="button"
                                {id}
                                class="mark round"
                                aria-label="Show {MomentNames.round}"
                                aria-labelledby="{id} {id}-ring"
                                aria-current={here ? 'step' : undefined}
                                data-history-opens={entry.jumpIndex}
                                data-history-here={here ? '' : undefined}
                                disabled={!moments.available}
                                onclick={(event) => openMoment(event, entry)}
                            >
                                {@render ruled(entry, `${id}-ring`)}
                            </button>
                        {:else}
                            <span class="mark">{@render ruled(entry)}</span>
                        {/if}
                    </li>
                {/if}
            {/each}
            {#if started}
                <li class="entry" data-history-start>
                    {@render dot()}
                    <div class="start">
                        <span class="seats" role="img" aria-label={openingName}>
                            {#each opening as playerId (playerId)}<PartPicture
                                    part={{ kind: 'seat', playerId }}
                                    {size}
                                />{/each}
                        </span>
                        <span class="time">{timeAgo.format(gameSession.game.createdAt)}</span>
                    </div>
                </li>
            {/if}
        </ol>
        <ScrollPoint atEnd />
    </div>
    {#if layout.upright && away}
        <button
            type="button"
            class="absolute inset-0"
            aria-label="Bring the history back"
            data-history-back
            onclick={({ currentTarget }) => slideListIn(currentTarget, layout.reducedMotion)}
        ></button>
    {/if}
</div>

<style>
    .log {
        --pointed-ground: color-mix(in srgb, var(--feudum-frame) 55%, transparent);
        --gilt-line: inset 0 0 0 1px var(--feudum-gilt);
        --pointed-line: var(--gilt-line);

        margin-left: 8px;
        border-left: 1px solid var(--feudum-frame);
        list-style: none;
    }

    .entry {
        position: relative;
        margin-bottom: 8px;
        padding-left: 8px;
    }

    .dot {
        position: absolute;
        top: 13px;
        left: -6.5px;
        width: 12px;
        height: 12px;
        border: 1.5px solid var(--feudum-gilt);
        border-radius: 50%;
        background:
            linear-gradient(var(--feudum-frame), var(--feudum-frame)), var(--feudum-surface-raised);
    }

    .pressed {
        display: flex;
        align-items: flex-start;
    }

    .body {
        display: flex;
        min-width: 0;
        min-height: 44px;
        flex: 1;
        flex-direction: column;
        gap: 6px;
        padding: 5px 6px 7px;
        border-radius: 8px;
        text-align: left;
    }

    .lines {
        display: flex;
        min-width: 0;
        flex-direction: column;
        gap: 6px;
    }

    .body:focus-visible {
        background: var(--pointed-ground);
        box-shadow: var(--pointed-line);
    }

    /* A finger leaves no hover behind. */
    @media (hover: hover) {
        .body:hover:not(:disabled),
        .round:hover:not(:disabled) {
            background: var(--pointed-ground);
            box-shadow: var(--pointed-line);
        }

        .replay:hover:not(:disabled) {
            border-color: var(--feudum-gilt);
        }
    }

    .back {
        --pointed-line: none;
    }

    .log [data-history-here] {
        --pointed-line: var(--gilt-line);

        background: var(--pointed-ground);
        box-shadow: var(--gilt-line);
    }

    .replay {
        position: relative;
        display: grid;
        width: 28px;
        height: 28px;
        flex-shrink: 0;
        place-items: center;
        margin-top: 3px;
        border: 1px solid var(--feudum-frame);
        border-radius: 50%;
        color: var(--feudum-text);
    }

    .replay::after,
    .round::after {
        position: absolute;
        inset: -9px;
        content: '';
    }

    .start {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px;
        padding: 8px 6px;
    }

    .seats {
        display: inline-flex;
        flex-wrap: wrap;
        gap: 6px;
    }

    .head {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 13px;
    }

    .name {
        display: inline-flex;
        min-width: 0;
        overflow: hidden;
    }

    .name > :global(*) {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .time {
        flex-shrink: 0;
        margin-right: auto;
        color: var(--feudum-text-muted);
        font-size: 11px;
    }

    .divider {
        margin: 2px 0 8px;
        color: var(--feudum-text-muted);
    }

    .mark {
        position: relative;
        display: flex;
        width: 100%;
        align-items: center;
        gap: 10px;
        padding-right: 6px;
        border-radius: 8px;
    }

    .round::after {
        inset: -7px 0;
    }

    .sign {
        display: flex;
    }

    .rule {
        height: 1px;
        flex: 1;
        background: var(--feudum-frame);
    }

    @media (pointer: coarse), (width < 40rem), (max-height: 520px) and (orientation: landscape) {
        .replay {
            width: 44px;
            height: 44px;
            margin-top: 0;
        }

        .round {
            min-height: 44px;
        }

        .replay::after,
        .round::after {
            content: none;
        }
    }
</style>

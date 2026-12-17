<script lang="ts">
    import type { Attachment } from 'svelte/attachments'
    import type { GameAction } from '@tabletop/common'
    import { KINGDOMS } from '@tabletop/ur-1830-bc'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import {
        HistoryPhase,
        historyChapters,
        type HistoryBlock,
        type HistoryLine
    } from '$lib/utils/historyChapters.js'
    import { stateShape } from '$lib/utils/stateShape.js'
    import { StateColor, StateInk } from '$lib/utils/palette.js'
    import OwnershipMarker from './board/OwnershipMarker.svelte'

    const session = getGameSession()

    const PHASE_NAME: Record<HistoryPhase, string> = {
        [HistoryPhase.Division]: 'Dividing the nations',
        [HistoryPhase.Settlement]: 'Settlement',
        [HistoryPhase.Development]: 'Development',
        [HistoryPhase.Rain]: 'Rainy season'
    }

    // The scribe's record, oldest first, by round and phase, each turn under its player or state.
    const rounds = $derived(
        historyChapters(session.actions, (playerId) => session.nameOf(playerId))
    )

    const shownId = $derived(session.isViewingHistory ? session.currentAction?.id : undefined)

    async function jumpTo(action: GameAction) {
        if (action.index !== undefined) await session.history.goToActionIndex(action.index)
    }

    const openAtEnd: Attachment<HTMLElement> = (node) => {
        void session.actions.length
        let scroller = node.parentElement
        while (scroller && !['auto', 'scroll'].includes(getComputedStyle(scroller).overflowY)) {
            scroller = scroller.parentElement
        }
        if (scroller && !session.isViewingHistory) scroller.scrollTop = scroller.scrollHeight
    }

    const isShown = (lines: HistoryLine[]) => lines.some((line) => line.action.id === shownId)

    type Ledgered = Extract<HistoryBlock, { kind: 'player' | 'passes' }>
    type Run = { id: string; ledger: Ledgered[] } | { id: string; block: HistoryBlock }

    // Players' turns and passes one after another share a ledger, its names in one column.
    function runs(blocks: HistoryBlock[]): Run[] {
        const result: Run[] = []
        for (const block of blocks) {
            const previous = result.at(-1)
            if (block.kind === 'player' || block.kind === 'passes') {
                if (previous && 'ledger' in previous) previous.ledger.push(block)
                else result.push({ id: block.id, ledger: [block] })
            } else result.push({ id: block.id, block })
        }
        return result
    }
</script>

{#snippet marker(playerId: string)}
    <svg viewBox="-12 -12 24 24" class="marker" aria-hidden="true">
        <OwnershipMarker x={0} y={0} size={22} color={session.colors.getPlayerColor(playerId)} />
    </svg>
{/snippet}

{#snippet lines(entries: HistoryLine[])}
    {#each entries as line (line.action.id)}
        <button
            type="button"
            class="line"
            class:shown={line.action.id === shownId}
            onclick={() => jumpTo(line.action)}>{line.text}</button
        >
    {/each}
{/snippet}

<div class="history" {@attach openAtEnd}>
    {#each rounds as round (round.id)}
        <section class="round">
            {#if round.round > 0}<h3>Round {round.round}</h3>{/if}
            {#each round.phases as chapter (chapter.id)}
                <p class="phase"><span>{PHASE_NAME[chapter.phase]}</span></p>
                {#each runs(chapter.blocks) as run (run.id)}
                    {#if 'ledger' in run}
                        <div class="ledger">
                            {#each run.ledger as block (block.id)}
                                {#if block.kind === 'player'}
                                    <span class="who"
                                        >{@render marker(block.playerId)}{session.nameOf(
                                            block.playerId
                                        )}</span
                                    >
                                    <span class="said">{@render lines(block.lines)}</span>
                                {:else}
                                    {@const last = block.lines.at(-1)}
                                    <button
                                        type="button"
                                        class="line passes"
                                        class:shown={isShown(block.lines)}
                                        onclick={() => last && jumpTo(last.action)}
                                    >
                                        <span class="passed">Passed</span>
                                        {#each block.playerIds as playerId, index (index)}
                                            <span class="passer"
                                                >{@render marker(playerId)}{session.nameOf(
                                                    playerId
                                                )}</span
                                            >
                                        {/each}
                                    </button>
                                {/if}
                            {/each}
                        </div>
                    {:else if run.block.kind === 'state'}
                        {@const block = run.block}
                        {@const shape = stateShape(block.kingdomId)}
                        <div class="state-turn">
                            <div
                                class="band"
                                style:background={StateColor[block.kingdomId]}
                                style:color={StateInk[block.kingdomId]}
                            >
                                <svg viewBox={shape.viewBox} class="shape" aria-hidden="true">
                                    <path
                                        d={shape.outline}
                                        fill="currentColor"
                                        stroke="currentColor"
                                        stroke-width="10"
                                        stroke-linejoin="round"
                                    ></path>
                                </svg>
                                <span class="state-name">{KINGDOMS[block.kingdomId].name}</span>
                                {#if block.monarchId}
                                    <span class="monarch">♛ {session.nameOf(block.monarchId)}</span>
                                {/if}
                            </div>
                            <div class="body">{@render lines(block.lines)}</div>
                        </div>
                    {:else}
                        <div class="event" class:eridu={run.block.kind === 'eridu'}>
                            {#if run.block.kind === 'eridu'}<span class="tag">Eridu</span>{/if}
                            {@render lines(run.block.lines)}
                        </div>
                    {/if}
                {/each}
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
        font-size: 13px;
        line-height: 1.35;
    }
    .round {
        display: flex;
        flex-direction: column;
        gap: 4px;
        padding: 6px 8px 8px;
        border-radius: 8px;
        background: var(--ur-shell);
        color: var(--ur-bitumen);
    }
    h3 {
        margin: 0;
        font-family: 'Ur Cinzel', serif;
        font-size: 15px;
        font-weight: 800;
    }
    /* A phase between thin rules, like a ruled division on a tablet */
    .phase {
        display: flex;
        align-items: center;
        gap: 8px;
        margin: 4px 0 1px;
        color: color-mix(in srgb, var(--ur-bitumen) 70%, transparent);
        font-family: 'Ur Cinzel', serif;
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.12em;
        text-transform: uppercase;
    }
    .phase::before,
    .phase::after {
        content: '';
        flex: 1;
        border-top: 1px solid color-mix(in srgb, var(--ur-bitumen) 30%, transparent);
    }
    .line {
        display: block;
        width: 100%;
        padding: 1px 6px;
        border-radius: 3px;
        text-align: left;
    }
    .line:hover {
        background: color-mix(in srgb, var(--ur-clay) 50%, transparent);
    }
    .line.shown {
        outline: 2px solid var(--ur-bitumen);
    }
    .marker {
        display: inline-block;
        width: 14px;
        height: 14px;
    }
    .ledger {
        display: grid;
        grid-template-columns: max-content 1fr;
        align-items: start;
        column-gap: 4px;
        row-gap: 1px;
        padding-left: 4px;
    }
    .who {
        padding-top: 1px;
        font-weight: 700;
        white-space: nowrap;
    }
    .marker {
        margin-right: 4px;
        vertical-align: -2px;
    }
    .said {
        min-width: 0;
    }
    .state-turn {
        margin: 2px 0;
        overflow: hidden;
        border-radius: 5px;
        box-shadow: 0 0 0 1px rgba(28, 18, 12, 0.5);
        background: #fbf4e6;
    }
    .band {
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 3px 8px;
        border-bottom: 1px solid rgba(28, 18, 12, 0.5);
    }
    .shape {
        flex: none;
        width: 16px;
        height: 16px;
    }
    .state-name {
        flex: 1;
        font-family: 'Ur Cinzel', serif;
        font-size: 12px;
        font-weight: 800;
        letter-spacing: 0.05em;
        text-transform: uppercase;
    }
    .monarch {
        font-size: 12px;
        font-weight: 700;
    }
    .body {
        padding: 2px 2px 3px;
    }
    .passes {
        grid-column: 1 / -1;
        padding-left: 0;
        color: color-mix(in srgb, var(--ur-bitumen) 80%, transparent);
    }
    .passed {
        margin-right: 8px;
        font-style: italic;
    }
    .passer {
        margin-right: 10px;
        white-space: nowrap;
    }
    .event {
        color: color-mix(in srgb, var(--ur-bitumen) 80%, transparent);
        font-style: italic;
    }
    .eridu {
        display: flex;
        align-items: baseline;
        font-style: normal;
    }
    .tag {
        flex: none;
        padding-left: 4px;
        font-family: 'Ur Cinzel', serif;
        font-size: 11px;
        font-weight: 800;
        letter-spacing: 0.06em;
    }
</style>

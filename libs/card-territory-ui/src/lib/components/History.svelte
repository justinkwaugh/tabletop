<script lang="ts">
    import type { Snippet } from 'svelte'
    import { fade } from 'svelte/transition'
    import type { GameAction } from '@tabletop/common'
    import { getTableSession } from '../model/tableContext.svelte.js'
    import {
        changesBoard,
        historyEntries,
        historySections,
        type HistoryEntry,
        type HistoryRules,
        type NoteEntry,
        type TurnEntry
    } from '../history/historyEntries.js'
    import { ms } from '../animators/tempo.js'
    import type { CoinFace } from '../board/icons.js'
    import type { Phrase } from '../words/phrase.js'
    import PhraseLine from './PhraseLine.svelte'
    import PowerCoin from './PowerCoin.svelte'

    // The game's history, newest first, by round: each colour's turn with a line for each of its
    // steps and the coins of the powers it used, and what happened outside any turn; either replays
    // on the board if it changed it. The title words each action and says what makes a turn, and
    // may draw a step itself (`line`), with its own cards among the words.
    let {
        rules,
        describeAction,
        describeStep,
        actionCoins,
        line
    }: {
        rules: HistoryRules
        describeAction: (action: GameAction) => string | undefined
        // A step's line, with the turn's actions about it, so a title may tell several as one.
        describeStep: (action: GameAction, turn: readonly GameAction[]) => Phrase | undefined
        actionCoins: (action: GameAction) => CoinFace[]
        line?: Snippet<[Phrase]>
    } = $props()

    const session = getTableSession()

    // While a turn replays, the list stays as it was, rather than following the board back
    // through the turn and forward again.
    let replaying = $state.raw<{ entryId: string; entries: HistoryEntry[] } | undefined>()
    const liveEntries = $derived(historyEntries(session.actions, rules))
    // Notes and finished turns that say nothing are left out, and a section left with nothing with
    // them.
    const sections = $derived(
        historySections((replaying?.entries ?? liveEntries).filter(saysSomething)).filter(
            (section) => section.entries.length > 0
        )
    )

    function saysSomething(entry: HistoryEntry): boolean {
        if (entry.kind === 'note') return describeAction(entry.action) !== undefined
        return entry.kind === 'round' || !entry.ended || steps(entry).length > 0
    }

    async function replay(entry: TurnEntry | NoteEntry) {
        if (replaying) return
        replaying = { entryId: entry.id, entries: liveEntries }
        const [first, last] =
            entry.kind === 'turn' ? [entry.firstIndex, entry.lastIndex] : [entry.index, entry.index]
        try {
            await session.history.replayRange(first, last)
        } finally {
            replaying = undefined
        }
    }

    // Each line of a turn, with the coins of the powers it took.
    function steps(entry: TurnEntry): { step: Phrase; coins: CoinFace[] }[] {
        return entry.actions.flatMap((action) => {
            const step = describeStep(action, entry.actions)
            return step === undefined ? [] : [{ step, coins: actionCoins(action) }]
        })
    }

    function seatColor(factionId: number): string | undefined {
        return session.swatchOf(session.gameState.faction(factionId).color)
    }
</script>

{#snippet coins(faces: CoinFace[])}
    {#each faces as face, index (index)}
        <svg class="coin" viewBox="-13 -13 26 26" aria-hidden="true"><PowerCoin kind={face} /></svg>
    {/each}
{/snippet}

{#snippet words(step: Phrase)}{#if line}{@render line(step)}{:else}<PhraseLine
            {step}
        />{/if}{/snippet}

{#snippet turn(entry: TurnEntry)}
    {@const [first, ...rest] = steps(entry)}
    <span class="seat" style:background={seatColor(entry.factionId)}></span>
    <span class="body">
        <span class="opening"
            ><b>{session.factionLabel(entry.factionId)}</b>
            {#if first}{@render coins(first.coins)}{@render words(first.step)}{:else}is taking their
                turn{/if}</span
        >
        {#each rest as each, index (index)}
            <span class="step"
                >{#if each.coins.length > 0}<span class="coins">{@render coins(each.coins)}</span
                    >{/if}<span>{@render words(each.step)}</span></span
            >
        {/each}
    </span>
{/snippet}

{#snippet note(text: string)}
    <span class="seat none"></span>
    <span class="body">{text}</span>
{/snippet}

{#snippet replayable(entry: TurnEntry | NoteEntry, text?: string)}
    <button
        type="button"
        class="entry replayable"
        class:note={text !== undefined}
        class:replaying={replaying?.entryId === entry.id}
        title="Replay on the board"
        onclick={() => replay(entry)}
        in:fade={{ duration: ms(200) }}
    >
        {#if entry.kind === 'turn'}{@render turn(entry)}{:else}{@render note(text ?? '')}{/if}
    </button>
{/snippet}

<div class="history">
    {#each sections as section (section.id)}
        <div class="divider">{section.title}</div>
        {#each section.entries as entry (entry.id)}
            {#if entry.kind === 'turn' && entry.ended && changesBoard(entry, rules)}
                {@render replayable(entry)}
            {:else if entry.kind === 'turn'}
                <div class="entry" class:open={!entry.ended} in:fade={{ duration: ms(200) }}>
                    {@render turn(entry)}
                </div>
            {:else}
                {@const text = describeAction(entry.action)}
                {#if text && rules.changesBoard(entry.action)}
                    {@render replayable(entry, text)}
                {:else if text}
                    <div class="entry note" in:fade={{ duration: ms(200) }}>
                        {@render note(text)}
                    </div>
                {/if}
            {/if}
        {/each}
    {:else}
        <div class="quiet">Nothing has happened yet</div>
    {/each}
</div>

<style>
    .history {
        display: flex;
        flex-direction: column;
        gap: 2px;
        padding: 6px;
        border-radius: 10px;
        background: var(--ct-panel);
        box-shadow: var(--ct-panel-shadow);
        border: 1px solid var(--ct-panel-edge);
        color: var(--ct-ink);
        max-height: 70dvh;
        overflow-y: auto;
    }

    .entry {
        display: flex;
        gap: 9px;
        width: 100%;
        padding: 5px 8px;
        border-radius: 6px;
        text-align: left;
        font-size: 14px;
        line-height: 1.35;
        color: inherit;
        background: transparent;
    }

    /* A colour's dot, ringed so black shows on the panel. */
    .seat {
        flex-shrink: 0;
        width: 10px;
        height: 10px;
        margin-top: 4px;
        border-radius: 999px;
        box-shadow: 0 0 0 1px rgb(239 230 208 / 0.45);
    }

    .seat.none {
        visibility: hidden;
    }

    .body {
        display: flex;
        flex-direction: column;
        gap: 1px;
        min-width: 0;
    }

    .opening b {
        font-weight: 600;
    }

    /* A wrapped line hangs after its coins. */
    .step {
        display: flex;
        align-items: baseline;
        font-size: 13px;
        color: var(--ct-ink-quiet);
    }

    .coins {
        flex-shrink: 0;
    }

    /* A power's coin before the words, as in the action panel, a little over the text's
       height. */
    .coin {
        display: inline-block;
        width: 1.25em;
        height: 1.25em;
        margin-right: 0.3em;
        vertical-align: -0.3em;
    }

    .coin + .coin {
        margin-left: -0.15em;
    }

    .note .body,
    .quiet {
        color: var(--ct-ink-quiet);
    }

    .quiet {
        padding: 6px 8px;
        font-size: 14px;
    }

    .open {
        background: rgb(239 230 208 / 0.04);
    }

    .replaying {
        background: rgb(94 240 255 / 0.12);
    }

    @media (hover: hover) {
        .replayable:hover {
            background: var(--ct-panel-hover);
        }
    }

    .divider {
        display: flex;
        align-items: center;
        gap: 8px;
        margin: 8px 4px 4px;
        font-size: 11px;
        letter-spacing: 0.18em;
        text-transform: uppercase;
        color: var(--ct-ink-quiet);
    }

    .divider::before,
    .divider::after {
        content: '';
        flex: 1;
        height: 1px;
        background: var(--ct-panel-rule);
    }
</style>

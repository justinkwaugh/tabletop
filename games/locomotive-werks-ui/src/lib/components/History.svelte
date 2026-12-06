<script lang="ts">
    import { PlayerName } from '@tabletop/frontend-components'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import {
        phaseTag,
        sellingEndsText,
        turnLines,
        winVerb,
        type HistoryLine,
        type LineSegment
    } from '$lib/utils/describeAction.js'
    import { historyRounds } from '$lib/utils/history.js'
    import DieChange from './DieChange.svelte'
    import HistoryRoundEnd from './HistoryRoundEnd.svelte'
    import LocoName from './LocoName.svelte'
    import PlayerChip from './PlayerChip.svelte'
    import SaleDie from './SaleDie.svelte'

    // One entry per player turn, newest first, each round under its heading: the player, the
    // phase, and a line for every outcome, including the turns the engine passed over. Pressing an
    // entry or a round heading only moves the board there.
    const gameSession = getGameSession()

    const DIE_SIZE = 15

    const rounds = $derived(
        historyRounds(
            gameSession.actions.toSorted((a, b) => (a.index ?? 0) - (b.index ?? 0)),
            gameSession.gameState.roundManager.series,
            gameSession.gameState.phaseManager.series
        )
            .filter((round) => round.number > 0 || round.entries.length > 0)
            .toReversed()
    )

    async function jumpTo(index: number | undefined) {
        if (index !== undefined) {
            await gameSession.history.goToActionIndex(index)
        }
    }

    function onKey(event: KeyboardEvent, index: number | undefined) {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            void jumpTo(index)
        }
    }
</script>

{#snippet segment(part: LineSegment, quiet: boolean)}
    {#if typeof part === 'string'}<span>{part}</span>{:else if 'locomotiveId' in part}<LocoName
            locomotiveId={part.locomotiveId}
            {quiet}
        />{:else if 'sale' in part}<DieChange
            plan={part.sale}
            size={DIE_SIZE}
        />{:else if 'die' in part}<SaleDie face={part.die} size={DIE_SIZE} />{:else}<span
            class="dot">·</span
        >{/if}
{/snippet}

{#snippet line(item: HistoryLine)}
    <div class="line" class:quiet={item.quiet} class:sub={item.sub}>
        <span class="text">
            {#each item.text as part, index (index)}{@render segment(
                    part,
                    item.quiet === true
                )}{/each}
        </span>
        {#if item.amount}<span class="amount px">{item.amount}</span>{/if}
    </div>
{/snippet}

<div class="history">
    {#if gameSession.gameState.result && gameSession.gameState.winningPlayerIds.length > 0}
        <div class="milestone">
            Game over:
            {#each gameSession.gameState.winningPlayerIds as playerId, index (playerId)}
                {#if index > 0}and{/if}
                <PlayerName {playerId} />
            {/each}
            {winVerb(gameSession.gameState.winningPlayerIds, gameSession.myPlayerId)}
        </div>
    {/if}
    {#each rounds as round (round.key)}
        {#if round.number > 0}
            <div
                class="milestone"
                class:jump={round.lastIndex !== undefined}
                role="button"
                tabindex="0"
                title="Show the board at the end of this round"
                onclick={() => jumpTo(round.lastIndex)}
                onkeydown={(event) => onKey(event, round.lastIndex)}
            >
                Round {round.number}
            </div>
        {/if}
        {#each round.entries.toReversed() as entry (entry.key)}
            {#if entry.kind === 'turn'}
                <section class="entry">
                    <div
                        class="head jump"
                        role="button"
                        tabindex="0"
                        title="Show the board after this"
                        onclick={() => jumpTo(entry.jumpIndex)}
                        onkeydown={(event) => onKey(event, entry.jumpIndex)}
                    >
                        <PlayerChip playerId={entry.playerId} size={24} />
                        <span class="name">{gameSession.getPlayerName(entry.playerId)}</span>
                        {#if entry.playerId === gameSession.myPlayerId}<span class="you">you</span
                            >{/if}
                        <span class="tag">{phaseTag(entry.phase)}</span>
                    </div>
                    {#each turnLines(entry) as item, index (index)}
                        {@render line(item)}
                    {/each}
                </section>
            {:else if entry.kind === 'sellingEnds'}
                <div
                    class="ends jump"
                    role="button"
                    tabindex="0"
                    title="Show the board after this"
                    onclick={() => jumpTo(entry.jumpIndex)}
                    onkeydown={(event) => onKey(event, entry.jumpIndex)}
                >
                    {sellingEndsText(entry.reason)}
                </div>
            {:else}
                <HistoryRoundEnd {entry} onjump={() => jumpTo(entry.jumpIndex)} />
            {/if}
        {/each}
    {/each}
</div>

<style>
    .history {
        display: flex;
        flex-direction: column;
        gap: 5px;
        min-width: 0;
        color: #232d36;
        font-family: 'LW Baskerville', Georgia, serif;
        font-size: 13.5px;
    }

    .milestone {
        border-radius: 6px;
        background: #25303a;
        color: #dbe3ea;
        padding: 3px 8px;
        font-family: 'LW Playfair', Georgia, serif;
        font-size: 15px;
        text-align: center;
    }

    .entry {
        display: flex;
        flex-direction: column;
        gap: 2px;
        min-width: 0;
        border-radius: 6px;
        background: #eef2f5;
        box-shadow: inset 0 0 0 1px #a7b8c5;
        padding: 5px 9px 6px;
    }

    .head {
        display: flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
        height: 26px;
    }

    .name {
        min-width: 0;
        overflow: hidden;
        font-size: 14px;
        font-weight: 700;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .you {
        flex: none;
        border-radius: 999px;
        padding: 1px 7px 2px;
        background: #25303a;
        color: #e9eef2;
        font-size: 12px;
        font-weight: 700;
        line-height: 1.2;
    }

    .tag {
        flex: none;
        margin-left: auto;
        border-radius: 4px;
        padding: 2px 6px;
        background: #dde5eb;
        color: #46596b;
        font:
            12px 'Helvetica Neue',
            Arial,
            sans-serif;
        letter-spacing: 0.02em;
        white-space: nowrap;
    }

    .jump {
        cursor: pointer;
    }

    .line {
        display: flex;
        align-items: flex-start;
        gap: 8px;
        min-height: 20px;
        padding-left: 30px;
        line-height: 1.35;
    }

    .text {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0 5px;
        min-width: 0;
    }

    .amount {
        flex: none;
        margin-left: auto;
        font-size: 16px;
        white-space: nowrap;
    }

    .px {
        font-family: 'LW Abril', Georgia, serif;
        font-weight: 400;
        letter-spacing: 0.01em;
    }

    .quiet {
        color: #46596b;
        font-style: italic;
    }

    .sub {
        min-height: 18px;
        padding-left: 42px;
        color: #46596b;
        font-size: 12.5px;
    }

    .dot {
        color: #7d8d99;
        font-style: normal;
    }

    .ends {
        border-radius: 6px;
        background: #dbe3e9;
        box-shadow: inset 0 0 0 1px #a7b8c5;
        padding: 3px 8px;
        color: #46596b;
        font-size: 13px;
        font-style: italic;
        text-align: center;
    }
</style>

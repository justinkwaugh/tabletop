<script lang="ts">
    import type { Attachment } from 'svelte/attachments'
    import { isServeDinner } from '@tabletop/food-chain-magnate'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { tell } from '$lib/utils/describe.js'
    import { milestoneDefinition } from '@tabletop/food-chain-magnate'
    import { MILESTONE_ART } from '$lib/utils/art.js'
    import { milestoneEffect, milestoneFill } from '$lib/utils/milestoneNews.js'
    import {
        HISTORY_PHASE_NAMES,
        consequences,
        historyRounds,
        milestonesReached
    } from '$lib/utils/history.js'

    const session = getGameSession()

    const rounds = $derived(historyRounds(session.actions))
    const shownId = $derived(session.historyStep?.id)
    const nameOf = (playerId: string) => session.nameOf(playerId)

    const openAtEnd: Attachment<HTMLElement> = (node) => {
        void session.actions.length
        let scroller = node.parentElement
        while (scroller && !['auto', 'scroll'].includes(getComputedStyle(scroller).overflowY)) {
            scroller = scroller.parentElement
        }
        if (scroller && !session.isViewingHistory) scroller.scrollTop = scroller.scrollHeight
    }
</script>

<div class="history" {@attach openAtEnd}>
    {#each rounds as round (round.id)}
        <section>
            <h3 class="fc-script">{round.round === 0 ? 'Grand opening' : `Turn ${round.round}`}</h3>
            <div class="fc-checker"></div>
            {#each round.chapters as chapter (chapter.id)}
                {#if round.round > 0}
                    <p class="phase fc-caps">{HISTORY_PHASE_NAMES[chapter.phase]}</p>
                {/if}
                {#each chapter.blocks as block (block.id)}
                    {@const chain = block.playerId ? session.chain(block.playerId) : undefined}
                    <div class="entry" class:turn={chain !== undefined}>
                        {#if chain && block.playerId}
                            <span class="who" style:background={chain.fill} style:color={chain.ink}>
                                <img src={chain.art.logo} alt="" draggable="false" />
                                {session.nameOf(block.playerId)}
                            </span>
                        {/if}
                        {#each block.actions as action (action.id)}
                            {@const told = tell(action)}
                            {@const after = consequences(action, nameOf)}
                            {#if told}
                                <div class="line" class:shown={action.id === shownId}>
                                    <span class="main">
                                        {#if told.playerId && !chain}<b
                                                >{session.nameOf(told.playerId)}</b
                                            >{' '}{told.text}{:else if chain}{told.text
                                                .charAt(0)
                                                .toUpperCase()}{told.text.slice(
                                                1
                                            )}{:else}{told.text}{/if}
                                    </span>
                                    {#each after as detail (detail)}
                                        <span class="detail">{detail}</span>
                                    {/each}
                                    {#each milestonesReached(action) as reached (`${reached.playerId}/${reached.milestone}`)}
                                        {@const milestone = milestoneDefinition(reached.milestone)}
                                        <span class="milestone">
                                            <img
                                                src={MILESTONE_ART[reached.milestone]}
                                                style:background={milestoneFill(reached.milestone)}
                                                alt=""
                                                draggable="false"
                                            />
                                            <span>
                                                <b
                                                    >{chain
                                                        ? 'Milestone'
                                                        : session.nameOf(reached.playerId)}: {milestone.name}</b
                                                >
                                                <span class="effect"
                                                    >{milestoneEffect(
                                                        reached.milestone,
                                                        reached.playerId === session.myPlayerId
                                                    )}</span
                                                >
                                            </span>
                                        </span>
                                    {/each}
                                    {#if isServeDinner(action) && (action.metadata?.sales.length ?? 0) > 0}
                                        <button
                                            type="button"
                                            class="bills fc-caps"
                                            onclick={() => (session.shownDinner = action.id)}
                                            >See the bills</button
                                        >
                                    {/if}
                                </div>
                            {/if}
                        {/each}
                    </div>
                {/each}
            {/each}
        </section>
    {/each}
</div>

<style>
    .history {
        display: flex;
        flex-direction: column;
        gap: 12px;
        padding: 4px 6px 14px;
        font-size: 13.5px;
        color: var(--fc-paper);
    }
    h3 {
        margin: 0 0 2px;
        font-size: 24px;
        line-height: 1.2;
        color: var(--fc-mustard);
    }
    .fc-checker {
        height: 4px;
        background-size: 4px 4px;
    }
    .phase {
        margin: 10px 0 3px;
        font-size: 12.5px;
        color: var(--fc-mint);
    }
    .entry {
        display: flex;
        flex-direction: column;
    }
    .entry.turn {
        margin: 4px 0 6px;
        border: 1.5px solid var(--fc-ink);
        border-radius: 7px;
        background: var(--fc-paper);
        color: var(--fc-ink);
        overflow: hidden;
    }
    .who {
        display: flex;
        align-items: center;
        gap: 7px;
        padding: 3px 8px 3px 4px;
        border-bottom: 1.5px solid var(--fc-ink);
        font-weight: 700;
    }
    .who img {
        width: 22px;
        height: 22px;
        border: 1.2px solid var(--fc-ink);
        border-radius: 50%;
        background: var(--fc-paper);
        object-fit: cover;
    }
    .line {
        display: flex;
        flex-direction: column;
        gap: 1px;
        padding: 3px 6px;
        border-radius: 4px;
        line-height: 1.35;
    }
    .turn .line {
        padding: 3px 9px;
        border-radius: 0;
    }
    .turn .line + .line {
        border-top: 1px dashed var(--fc-paper-edge);
    }
    .line.shown {
        background: var(--fc-mustard);
        color: var(--fc-ink);
    }
    .detail {
        padding-left: 10px;
        font-size: 12.5px;
        opacity: 0.82;
    }
    .milestone {
        display: flex;
        align-items: center;
        gap: 7px;
        margin: 3px 0;
        padding: 3px 7px 3px 3px;
        border: 1.5px solid var(--fc-ink);
        border-radius: 6px;
        background: var(--fc-mustard);
        color: var(--fc-ink);
        font-size: 12.5px;
        line-height: 1.2;
    }
    .milestone img {
        width: 38px;
        flex-shrink: 0;
        border: 1.2px solid var(--fc-ink);
        border-radius: 3px;
    }
    .milestone .effect {
        display: block;
    }
    .bills {
        align-self: flex-start;
        margin: 3px 0 2px 10px;
        padding: 2px 10px;
        border: 1.5px solid currentColor;
        border-radius: 999px;
        background: none;
        color: inherit;
        font-size: 12.5px;
        cursor: pointer;
    }
</style>

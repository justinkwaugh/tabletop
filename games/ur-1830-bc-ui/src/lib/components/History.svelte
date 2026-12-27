<script lang="ts">
    import Crown from './Crown.svelte'
    import type { Attachment } from 'svelte/attachments'
    import { KINGDOMS, type KingdomId } from '@tabletop/ur-1830-bc'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { HistoryPhase, historyChapters, type HistoryLine } from '$lib/utils/historyChapters.js'
    import { stateShape } from '$lib/utils/stateShape.js'
    import { StateColor, StateInk } from '$lib/utils/palette.js'
    import Entry from './history/Entry.svelte'
    import Harvest from './history/Harvest.svelte'
    import ToMap from './history/ToMap.svelte'
    import Who from './history/Who.svelte'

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

    const openAtEnd: Attachment<HTMLElement> = (node) => {
        void session.actions.length
        let scroller = node.parentElement
        while (scroller && !['auto', 'scroll'].includes(getComputedStyle(scroller).overflowY)) {
            scroller = scroller.parentElement
        }
        if (scroller && !session.isViewingHistory) scroller.scrollTop = scroller.scrollHeight
    }

    const isShown = (lines: HistoryLine[]) => lines.some((line) => line.action.id === shownId)
</script>

<!-- A step that happened on the map opens the map as it stood just after it. -->
{#snippet lines(entries: HistoryLine[], kingdomId?: KingdomId)}
    {#each entries as line (line.action.id)}
        {#if session.showsOnMap(line.action)}
            <button
                type="button"
                class="line mapped"
                class:shown={line.action.id === shownId}
                title="Show the map after this step"
                onclick={() => session.showHistoryMap([line.action], kingdomId)}
            >
                <Entry action={line.action} text={line.text} {kingdomId} /><ToMap />
            </button>
        {:else}
            <div class="line" class:shown={line.action.id === shownId}>
                <Entry action={line.action} text={line.text} {kingdomId} />
            </div>
        {/if}
    {/each}
{/snippet}

<div class="history" {@attach openAtEnd}>
    {#each rounds as round (round.id)}
        <section class="round">
            {#if round.round > 0}<h3>Round {round.round}</h3>{/if}
            {#each round.phases as chapter (chapter.id)}
                <p class="phase"><span>{PHASE_NAME[chapter.phase]}</span></p>
                {#each chapter.blocks as block (block.id)}
                    {#if block.kind === 'player'}
                        <div class="turn">
                            <span class="actor"><Who playerId={block.playerId} /></span>
                            {@render lines(block.lines)}
                        </div>
                    {:else if block.kind === 'passes'}
                        <div class="turn passes" class:shown={isShown(block.lines)}>
                            <span class="passers">
                                {#each block.playerIds as playerId, index (index)}
                                    <Who {playerId} bare />
                                {/each}
                            </span>
                            <span class="passed">passed</span>
                        </div>
                    {:else if block.kind === 'state'}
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
                                    <span class="monarch"
                                        ><Crown label="Monarch" />
                                        {session.nameOf(block.monarchId)}</span
                                    >
                                {/if}
                            </div>
                            <div class="body">{@render lines(block.lines, block.kingdomId)}</div>
                        </div>
                    {:else if block.kind === 'harvest'}
                        {@const actions = block.actions}
                        <Harvest
                            {actions}
                            {shownId}
                            onmap={actions.some((action) => session.showsOnMap(action))
                                ? () => session.showHistoryMap(actions)
                                : undefined}
                        />
                    {:else if block.kind === 'eridu'}
                        <div class="turn eridu">
                            <span class="actor tag">Eridu</span>
                            {@render lines(block.lines)}
                        </div>
                    {:else}
                        <div class="event">{@render lines(block.lines)}</div>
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
        padding: 0 4px;
        border-radius: 3px;
    }
    .mapped {
        display: block;
        text-align: left;
        cursor: pointer;
    }
    .mapped:hover {
        background: color-mix(in srgb, var(--ur-clay) 45%, transparent);
    }
    .shown {
        outline: 2px solid var(--ur-bitumen);
    }
    /* A player's turn: their marker and name, then what they did, which wraps under the name
       rather than beside a column of names. */
    .turn {
        display: flex;
        flex-wrap: wrap;
        align-items: baseline;
        column-gap: 2px;
        padding-left: 22px;
        border-radius: 3px;
    }
    .actor {
        margin-left: -18px;
        margin-right: 4px;
        line-height: 21px;
    }
    .turn .line {
        padding: 0 2px;
    }
    .passes {
        column-gap: 6px;
        color: color-mix(in srgb, var(--ur-bitumen) 75%, transparent);
    }
    /* The passers' markers stand where a turn's marker does, then what they did. */
    .passers {
        margin-left: -18px;
        line-height: 21px;
    }
    .passed {
        font-size: 12px;
        font-style: italic;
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
        overflow: hidden;
        font-size: 12px;
        font-weight: 700;
        white-space: nowrap;
        text-overflow: ellipsis;
    }
    .body {
        padding: 2px 4px 3px;
    }
    .event {
        color: color-mix(in srgb, var(--ur-bitumen) 85%, transparent);
    }
    .tag {
        font-family: 'Ur Cinzel', serif;
        font-size: 11px;
        font-weight: 800;
        letter-spacing: 0.06em;
    }
</style>

<script lang="ts">
    import type { Attachment } from 'svelte/attachments'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { HistoryPhase, historyChapters, type HistoryLine } from '$lib/utils/historyChapters.js'
    import { pieceColors } from '$lib/utils/palette.js'
    import { actionNotes } from '$lib/utils/powers.js'
    import Cattle from './Cattle.svelte'
    import PowerNote from './cards/PowerNote.svelte'
    import StoryParts from './cards/StoryParts.svelte'
    import StoryPicture from './cards/StoryPicture.svelte'
    import Holder from './players/Holder.svelte'

    const session = getGameSession()

    const PHASE_NAME: Record<HistoryPhase, string> = {
        [HistoryPhase.Setup]: 'First monuments',
        [HistoryPhase.Generosity]: 'The Generosity of Kings',
        [HistoryPhase.Culture]: 'Religion and Culture',
        [HistoryPhase.Revenues]: 'Revenues'
    }

    const rounds = $derived(historyChapters(session.actions))

    const shownId = $derived(session.historyStep?.id)

    const openAtEnd: Attachment<HTMLElement> = (node) => {
        void session.actions.length
        let scroller = node.parentElement
        while (scroller && !['auto', 'scroll'].includes(getComputedStyle(scroller).overflowY)) {
            scroller = scroller.parentElement
        }
        if (scroller && !session.isViewingHistory) scroller.scrollTop = scroller.scrollHeight
    }
</script>

{#snippet told(line: HistoryLine, turn: string | undefined)}
    {@const story = line.story}
    {@const notes = actionNotes(line.action, session.viewer)}
    {#if story.shares}
        <span class="shares">
            {#each story.shares as share (share.playerId)}
                <span class="share">
                    <Holder playerId={share.playerId} size={20} />
                    <span class="detail">
                        {#if share.fromCards > 0 || share.fromEngai > 0}
                            {share.income} income{#if share.fromEngai > 0}
                                {' '}({share.fromEngai} Engai){/if}{#if share.fromCards > 0}
                                {' '}+ {share.fromCards} from cards{/if}
                        {/if}
                    </span>
                    <span class="sum">+<Cattle count={share.cattle} /></span>
                </span>
            {/each}
        </span>
    {:else}
        <span class="lead">
            {#if turn}
                {#if story.lead}<StoryPicture picture={story.lead} />{/if}
            {:else if story.playerId}
                <Holder playerId={story.playerId} size={22} named={false} />
            {/if}
        </span>
        <span class="body">
            <span class="main">
                {#if !turn && story.playerId}<b>{session.nameOf(story.playerId)}</b
                    >{' '}{/if}<StoryParts parts={story.parts} opening={turn !== undefined} />
            </span>
            {#each story.details as row, index (index)}
                <span class="detail"><StoryParts parts={row} opening /></span>
            {/each}
            {#each notes as note (note.key)}
                <span class="detail"><PowerNote {note} small /></span>
            {/each}
        </span>
    {/if}
{/snippet}

<div class="history" {@attach openAtEnd}>
    {#each rounds as round (round.id)}
        <section>
            {#if round.round > 0}
                <h3 class="gz-display">Round {round.round}</h3>
                <div class="gz-frieze"></div>
            {/if}
            {#each round.chapters as chapter (chapter.id)}
                <p class="phase">{PHASE_NAME[chapter.phase]}</p>
                {#each chapter.blocks as block (block.id)}
                    {@const turn =
                        chapter.phase === HistoryPhase.Culture ? block.playerId : undefined}
                    <div class="block" class:turn={turn !== undefined}>
                        {#if turn}
                            {@const colors = pieceColors(session.colors.getPlayerColor(turn))}
                            <span
                                class="who gz-display"
                                style:background={colors.fill}
                                style:color={colors.ink}
                                style:border-color={colors.outline}
                                ><Holder playerId={turn} size={24} /></span
                            >
                        {/if}
                        {#each block.lines as line (line.action.id)}
                            {@const long =
                                line.story.details.length +
                                    actionNotes(line.action, session.viewer).length >
                                0}
                            {@const shown = line.action.id === shownId}
                            {#if session.showsOnMap(line.action)}
                                <button
                                    type="button"
                                    class="line mapped"
                                    class:shown
                                    class:long
                                    title="Show the map at this step"
                                    onclick={() => session.showHistoryMap(line.action)}
                                >
                                    {@render told(line, turn)}
                                    <svg class="to-map" viewBox="0 0 16 16" aria-hidden="true">
                                        <path d="M2 2h5v5H2zM9 2h5v5H9zM2 9h5v5H2z"></path>
                                        <path class="here" d="M9 9h5v5H9z"></path>
                                    </svg>
                                </button>
                            {:else}
                                <div class="line" class:shown class:long>
                                    {@render told(line, turn)}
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
        gap: 10px;
        padding: 4px 6px 12px;
        font-size: 13.5px;
    }
    h3 {
        margin: 0 0 3px;
        font-size: 18px;
        color: var(--gz-ochre);
    }
    .phase {
        margin: 10px 0 4px;
        font-size: 12.5px;
        font-weight: 700;
        color: var(--gz-bone-dim);
    }
    .block {
        display: flex;
        flex-direction: column;
    }
    .turn {
        margin-bottom: 8px;
        padding: 0 0 4px;
        border-radius: 6px;
        background: var(--gz-earth);
    }
    .who {
        display: flex;
        margin-bottom: 3px;
        padding: 3px 6px;
        border: 1.5px solid;
        border-radius: 6px 6px 0 0;
        font-size: 16px;
        line-height: 1.1;
    }
    .turn .line {
        margin: 0 4px;
    }
    .line {
        display: grid;
        grid-template-columns: 26px 1fr;
        align-items: center;
        gap: 8px;
        padding: 3px 4px;
        border-radius: 4px;
        text-align: left;
        line-height: 1.35;
    }
    /* A step that changed the map opens the map as it then stood. */
    .line.mapped {
        grid-template-columns: 26px 1fr 14px;
        cursor: pointer;
    }
    .to-map {
        width: 14px;
        height: 14px;
        fill: none;
        stroke: var(--gz-bone-dim);
        stroke-width: 1.5;
    }
    .to-map .here {
        fill: var(--gz-bone-dim);
    }
    .line.shown .to-map {
        stroke: currentColor;
    }
    .line.shown .to-map .here {
        fill: currentColor;
    }
    .line.long {
        align-items: start;
    }
    .line.mapped:hover {
        background: var(--gz-earth-high);
    }
    .line.shown {
        background: var(--gz-ochre);
        color: var(--gz-ochre-ink);
    }
    .line.shown :global(.power b),
    .line.shown .detail {
        color: inherit;
    }
    .lead {
        display: flex;
        align-items: center;
        justify-content: center;
        min-height: 22px;
    }
    .body {
        display: flex;
        flex-direction: column;
        gap: 1px;
        min-width: 0;
    }
    .detail {
        font-size: 12.5px;
        color: var(--gz-bone-dim);
    }
    .shares {
        grid-column: 1 / -1;
        display: flex;
        flex-direction: column;
        gap: 4px;
    }
    .share {
        display: grid;
        grid-template-columns: auto 1fr auto;
        align-items: center;
        gap: 8px;
    }
    .sum {
        font-weight: 700;
        white-space: nowrap;
    }
</style>

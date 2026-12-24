<script lang="ts">
    import type { Attachment } from 'svelte/attachments'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { historyTurns, type HistoryLine } from '$lib/utils/historyTurns.js'
    import Clipping from './news/Clipping.svelte'
    import Cube from './pieces/Cube.svelte'
    import WovenBand from './players/WovenBand.svelte'
    import StoryParts from './story/StoryParts.svelte'

    const session = getGameSession()
    const blocks = $derived(historyTurns(session.actions))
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

{#snippet told({ action, story }: HistoryLine, turnOf: string | undefined)}
    <div class="line" class:shown={action.id === shownId}>
        <p>
            {#if story.playerId && story.playerId !== turnOf}<b>{session.nameOf(story.playerId)}</b
                >:&nbsp;{/if}<StoryParts row={story.main} live />
        </p>
        {#each story.details as row, index (index)}
            <p class="detail"><StoryParts {row} live /></p>
        {/each}
        {#if story.news}<Clipping news={story.news} small />{/if}
    </div>
{/snippet}

<div class="history" data-testid="pp-history" {@attach openAtEnd}>
    {#each blocks as block (block.id)}
        <section class:turn={block.playerId}>
            {#if block.playerId}
                {@const tones = session.tonesOf(block.playerId)}
                <WovenBand color={tones.face} height={6} />
                <h3>
                    <Cube playerId={block.playerId} />{session.nameOf(block.playerId)}
                </h3>
            {/if}
            {#each block.lines as line (line.action.id)}
                {@render told(line, block.playerId)}
            {/each}
        </section>
    {/each}
    {#if blocks.length === 0}<p class="none">Nothing has happened yet.</p>{/if}
</div>

<style>
    .history {
        display: flex;
        flex-direction: column;
        gap: 9px;
        padding: 2px 0 12px;
        font-size: 14.5px;
        line-height: 1.42;
    }
    .turn {
        padding: 0 0 6px;
        background: var(--pp-wool);
    }
    h3 {
        display: flex;
        align-items: center;
        gap: 5px;
        margin: 0;
        padding: 5px 9px 2px;
        font-size: 15.5px;
        font-weight: 700;
    }
    .line {
        display: flex;
        flex-direction: column;
        gap: 1px;
        padding: 3px 9px;
    }
    .line.shown {
        background: var(--pp-wool-high);
        box-shadow: inset 0 0 0 1px var(--pp-camel);
    }
    p {
        margin: 0;
    }
    .detail {
        padding-left: 12px;
        font-size: 13.5px;
        color: var(--pp-dim);
    }
    .none {
        padding: 6px 9px;
        color: var(--pp-dim);
    }
</style>

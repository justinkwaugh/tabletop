<script lang="ts">
    import type { Attachment } from 'svelte/attachments'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import {
        HISTORY_PHASE_NAMES,
        HistoryPhase,
        chapterRows,
        historyRounds,
        orderTrack
    } from '$lib/utils/history.js'
    import HistoryRow from './history/HistoryRow.svelte'

    const session = getGameSession()

    const rounds = $derived(historyRounds(session.actions))
    const shownId = $derived(session.historyStep?.id)

    // A whole game is thousands of cards and icons, too many to lay out at once on a phone, so
    // earlier turns are drawn one per idle moment. Not content-visibility: WebKit and Firefox
    // jump a turn at a time as they size turns coming into view.
    let drawn = $state(2)
    const first = $derived(Math.max(0, rounds.length - drawn))

    $effect(() => {
        if (first === 0) return
        const more = () => (drawn += 1)
        if ('requestIdleCallback' in window) {
            const handle = requestIdleCallback(more, { timeout: 200 })
            return () => cancelIdleCallback(handle)
        }
        const handle = setTimeout(more, 16)
        return () => clearTimeout(handle)
    })

    // Laid out from the bottom (column-reverse), the box keeps the reader's place as turns are
    // drawn in above.
    const followEnd: Attachment<HTMLElement> = (node) => {
        void session.actions.length
        if (!session.isViewingHistory) node.scrollTo({ top: node.scrollHeight })
    }
</script>

<div class="scroller" {@attach followEnd}>
    <div class="history">
        {#each rounds.slice(first) as round (round.id)}
            <section>
                <h3 class="fc-script">
                    {round.round === 0 ? 'Grand opening' : `Turn ${round.round}`}
                </h3>
                <div class="fc-checker"></div>
                {#each round.chapters as chapter (chapter.id)}
                    {#if round.round > 0}
                        <p class="phase fc-caps">{HISTORY_PHASE_NAMES[chapter.phase]}</p>
                    {/if}
                    {#if chapter.phase === HistoryPhase.Order}
                        <ol class="track" aria-label="Order of business">
                            {#each orderTrack(chapter) as choice (choice.id)}
                                {@const chain = session.chain(choice.playerId)}
                                {@const name = session.nameOf(choice.playerId)}
                                <li class:shown={choice.id === shownId} title={name}>
                                    <span class="logo">
                                        <img
                                            src={chain.art.logo}
                                            alt=""
                                            draggable="false"
                                            style:border-color={chain.fill}
                                        />
                                        <span class="place">{choice.position + 1}</span>
                                    </span>
                                    <span class="sr-only">{name}</span>
                                </li>
                            {/each}
                        </ol>
                    {:else}
                        {#each chapterRows(chapter) as row (row.id)}
                            <HistoryRow {row} />
                        {/each}
                    {/if}
                {/each}
            </section>
        {/each}
    </div>
</div>

<style>
    .scroller {
        display: flex;
        flex-direction: column-reverse;
        height: 100%;
        overflow-y: auto;
    }
    .history {
        /* Short histories sit at the top of the box, not its bottom. */
        margin-bottom: auto;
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
    .track {
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
        margin: 2px 0 4px;
        padding: 0;
        list-style: none;
    }
    .track li {
        display: flex;
        flex: none;
        padding: 6px 4px 4px 9px;
        border-radius: 7px;
    }
    .track li.shown {
        background: var(--fc-mustard);
        color: var(--fc-ink);
    }
    .track .logo {
        position: relative;
        display: flex;
    }
    .track img {
        width: 40px;
        height: 40px;
        border: 3px solid;
        border-radius: 50%;
        background: var(--fc-paper);
        object-fit: cover;
    }
    .track .place {
        position: absolute;
        top: -3px;
        left: -7px;
        display: flex;
        align-items: center;
        justify-content: center;
        width: 18px;
        height: 18px;
        border: 1.5px solid var(--fc-ink);
        border-radius: 50%;
        background: var(--fc-paper);
        color: var(--fc-ink);
        font-family: var(--fc-caps);
        font-size: 11.5px;
        font-weight: 700;
        line-height: 1;
    }
</style>

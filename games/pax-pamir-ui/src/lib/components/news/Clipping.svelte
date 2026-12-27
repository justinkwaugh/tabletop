<script lang="ts">
    import type { Snippet } from 'svelte'
    import { UNIT_OF_MODE, type Mode, type ResolveToppleMetadata } from '@tabletop/pax-pamir'
    import { UNIT_NAMES } from '$lib/utils/cardText.js'
    import { columnHeadArt, mastheadArt } from '$lib/utils/art.js'
    import { COLUMN_HEADS, MASTHEADS, NEWS, newsColumn } from '$lib/utils/news.js'
    import EmpireFlag from '../pieces/EmpireFlag.svelte'

    // What the London papers made of a Topple: the back of the Regime card it fell under.
    let {
        news,
        small = false,
        children
    }: {
        news: ResolveToppleMetadata
        small?: boolean
        children?: Snippet
    } = $props()

    const regime = $derived(news.regime)
    const column = $derived(newsColumn(news.empire))
    const story = $derived(NEWS[regime][column])
    const counted = $derived(UNIT_NAMES[UNIT_OF_MODE[regime]])
    const missing = (modes: readonly Mode[]) =>
        modes.map((mode) => `no ${UNIT_NAMES[UNIT_OF_MODE[mode]].many}`).join(', ')
</script>

<article class="clipping" class:small>
    <img class="masthead" src={mastheadArt(regime)} alt={MASTHEADS[regime]} />
    <img class="head" src={columnHeadArt(column)} alt={COLUMN_HEADS[column]} />
    {#if story.lead}<p class="lead">{story.lead}</p>{/if}
    <p class="body">{story.body}</p>
    <table>
        <tbody>
            {#each news.counts as count (count.empire)}
                <tr class:won={count.empire === news.empire}>
                    <th><EmpireFlag empire={count.empire} size={14} named adjective /></th>
                    <td class="units"
                        >{count.units} {count.units === 1 ? counted.one : counted.many}</td
                    >
                    <td class="missing">{missing(count.missing)}</td>
                </tr>
            {/each}
        </tbody>
    </table>
    {@render children?.()}
</article>

<style>
    .clipping {
        display: flex;
        flex-direction: column;
        gap: 7px;
        padding: 14px 18px 14px;
        background: #f4efe4;
        color: #1b1716;
        clip-path: polygon(
            0 1%,
            23% 0,
            51% 0.8%,
            78% 0,
            100% 0.7%,
            99.5% 34%,
            100% 67%,
            99.4% 100%,
            70% 99.3%,
            44% 100%,
            19% 99.2%,
            0.5% 100%,
            0 62%,
            0.6% 30%
        );
    }
    img {
        display: block;
        margin: 0 auto;
    }
    .masthead {
        width: min(100%, 440px);
        padding-bottom: 6px;
        border-bottom: 3px double #1b1716;
    }
    .head {
        width: min(86%, 330px);
    }
    p {
        margin: 0;
    }
    .lead {
        font-size: 16px;
        font-style: italic;
        text-align: center;
    }
    .body {
        font-size: 15px;
        line-height: 1.4;
        text-align: justify;
        hyphens: auto;
    }
    table {
        align-self: center;
        border-top: 1px solid #1b1716;
        border-collapse: collapse;
        font-size: 14px;
    }
    th {
        padding: 2px 10px 2px 0;
        font-weight: 400;
        text-align: left;
    }
    td {
        padding: 2px 10px 2px 0;
        font-variant-numeric: lining-nums;
        text-align: left;
    }
    .units {
        white-space: nowrap;
    }
    .missing {
        padding-right: 0;
        font-style: italic;
    }
    tr.won td {
        font-weight: 700;
    }
    .small {
        gap: 5px;
        padding: 10px 12px;
    }
    .small .body {
        font-size: 13.5px;
        text-align: left;
    }
    .small .lead {
        font-size: 14px;
    }
    .small table {
        font-size: 13px;
    }
</style>

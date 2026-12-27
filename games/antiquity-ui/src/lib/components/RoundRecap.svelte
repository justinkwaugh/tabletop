<script lang="ts">
    import { addGoods, noGoods, totalGoods } from '@tabletop/antiquity'
    import { historyEntries, isEntry } from '$lib/history/historyEntries.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { counted } from '$lib/words/goodWords.js'
    import GoodToken from './GoodToken.svelte'
    import GoodsRow from './GoodsRow.svelte'

    // It stays for the whole building phase, so nothing below it moves.
    let { brief = false }: { brief?: boolean } = $props()

    const session = getGameSession()

    const entries = $derived(historyEntries(session.actions))
    const last = $derived.by(() => {
        const now = entries.findLastIndex((entry) => isEntry(entry, 'round'))
        const before = entries
            .slice(0, Math.max(0, now))
            .findLastIndex((entry) => isEntry(entry, 'round'))
        return before < 0 ? [] : entries.slice(before, now)
    })
    const own = $derived(session.me?.playerId)

    const harvested = $derived(
        last
            .flatMap((entry) => (isEntry(entry, 'harvest') ? entry.harvests : []))
            .find(({ playerId }) => playerId === own)?.goods
    )
    const lost = $derived.by(() => {
        const sum = noGoods()
        for (const entry of last) {
            if (!isEntry(entry, 'lost')) continue
            for (const { playerId, goods } of entry.losses)
                if (playerId === own) addGoods(sum, goods)
        }
        return sum
    })
    const found = $derived(
        last
            .flatMap((entry) => (isEntry(entry, 'explored') ? entry.finds : []))
            .filter(({ playerId }) => playerId === own)
            .map(({ good }) => good)
    )
    const gained = $derived.by(() => {
        const sum = noGoods()
        if (harvested) addGoods(sum, harvested)
        for (const good of found) sum[good] += 1
        return sum
    })
    const graves = $derived(
        last.reduce((sum, entry) => {
            const tolls = isEntry(entry, 'famine')
                ? entry.tolls
                : isEntry(entry, 'pollution')
                  ? entry.foulings
                  : []
            return sum + (tolls.find(({ playerId }) => playerId === own)?.graves ?? 0)
        }, 0)
    )
    const told = $derived(
        harvested !== undefined || found.length > 0 || graves > 0 || totalGoods(lost) > 0
    )
</script>

{#if told && brief}
    <p class="line">
        <b>Last round</b>
        {#if graves > 0}<b>{counted(graves, 'new grave')}</b>{/if}
        {#if totalGoods(lost) > 0}<b>{totalGoods(lost)} lost</b>{/if}
        {#if totalGoods(gained) > 0}<GoodsRow goods={gained} size={18} />{/if}
    </p>
{:else if told}
    <section>
        <h3>Last round</h3>
        <p>
            {#if harvested}<span>Harvested <GoodsRow goods={harvested} size={20} /></span>{/if}
            {#if found.length > 0}
                <span
                    >Found {#each found as good, index (index)}<GoodToken
                            {good}
                            size={20}
                        />{/each}</span
                >
            {/if}
            {#if totalGoods(lost) > 0}<span>Lost <GoodsRow goods={lost} size={20} /></span>{/if}
            {#if graves > 0}<b>{counted(graves, 'new grave')}</b>{/if}
        </p>
    </section>
{/if}

<style>
    section {
        margin: 0 4px 8px;
        padding-bottom: 8px;
        border-bottom: 1px solid var(--aq-rule);
    }

    h3 {
        margin: 0 0 3px;
        font-family: var(--aq-display);
        font-size: 16.5px;
        font-weight: 600;
        line-height: 1.25;
    }

    p {
        display: flex;
        flex-wrap: wrap;
        gap: 3px 14px;
        margin: 0;
        font-size: 15px;
        line-height: 1.3;
    }

    span {
        display: inline-flex;
        align-items: center;
        gap: 5px;
    }

    b {
        color: var(--aq-rubric);
    }

    @container offers (height < 205px) {
        section {
            flex: none;
            margin: 0 14px 0 2px;
            padding: 0;
            border: 0;
        }

        h3 {
            font-size: 15px;
            margin-bottom: 2px;
        }

        p {
            flex-direction: column;
            font-size: 14px;
        }
    }

    .line {
        display: flex;
        gap: 8px;
        overflow: hidden;
        min-height: 20px;
        margin: 0;
        white-space: nowrap;
    }

    .line b:first-child {
        color: inherit;
    }
</style>

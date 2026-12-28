<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { countedGood, goodName, goodsGo } from '$lib/words/goodWords.js'
    import { holderName } from '$lib/words/landWords.js'
    import GoodTile from '../../ui/GoodTile.svelte'
    import Holder from '../../ui/Holder.svelte'
    import Segments from '../../ui/Segments.svelte'
    import Note from './Note.svelte'
    import WayRow from './WayRow.svelte'

    const session = getGameSession()
    const { production } = session

    const output = $derived(production.recipe?.output)
</script>

{#if output}
    {#each production.ways as way (way.key)}
        <WayRow
            {way}
            label="Make {countedGood(output.good, output.count)}"
            disabled={production.ahead.length > 0 || production.outletOf(way) === undefined}
            onpress={() => production.produce(way)}
        >
            {#snippet product()}<GoodTile
                    good={output.good}
                    count={output.count}
                    size={34}
                    flat
                />{/snippet}
        </WayRow>
    {/each}
    {#if production.outlets.length > 1}
        <div class="put">
            {#if production.spills}<Note>What does not fit goes on the ground.</Note>{/if}
            <Segments
                label="Put the {goodName(output.good, 2)} on"
                options={production.outlets}
                chosen={production.outlet}
                name={(holder) => holderName(session.gameState, holder)}
                onchoose={(outlet) => production.putInto(outlet)}
                >{#snippet children(holder)}<Holder
                        {holder}
                        width={32}
                        laden={production.outlets.length > 2}
                    />{/snippet}</Segments
            >
        </div>
    {:else if production.outlet}
        <Note>
            The {goodsGo(output.good)} on {holderName(session.gameState, production.outlet)}.
        </Note>
    {/if}
{/if}

<style>
    .put {
        display: flex;
        flex-wrap: wrap-reverse;
        align-items: center;
        justify-content: flex-end;
        gap: 6px 10px;
    }

    .put > :global(p) {
        flex: 1 1 130px;
    }
</style>

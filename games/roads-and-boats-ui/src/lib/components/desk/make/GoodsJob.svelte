<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { countedGood } from '$lib/words/goodWords.js'
    import GoodTile from '../../ui/GoodTile.svelte'
    import WayRow from './WayRow.svelte'

    const { production } = getGameSession()

    const output = $derived(production.recipe?.output)
    const count = $derived((output?.count ?? 0) * production.times)
</script>

{#if output}
    {#each production.ways as way (way.key)}
        <WayRow
            {way}
            verb="Make"
            label="Make {countedGood(output.good, count)}"
            disabled={production.ahead.length > 0 || production.outletOf(way) === undefined}
            onpress={() => production.produce(way)}
        >
            {#snippet product()}<GoodTile good={output.good} {count} size={34} flat />{/snippet}
        </WayRow>
    {/each}
{/if}

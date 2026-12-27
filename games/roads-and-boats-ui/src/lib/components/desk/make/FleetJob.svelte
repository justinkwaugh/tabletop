<script lang="ts">
    import { fleetRecipe } from '@tabletop/roads-and-boats'
    import type { JobOf } from '$lib/model/productionDesk.svelte.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { aTransporter } from '$lib/words/landWords.js'
    import Fleet from '../../ui/Fleet.svelte'
    import Giving from './Giving.svelte'
    import WayRow from './WayRow.svelte'

    let { job }: { job: JobOf<'fleet'> } = $props()

    const session = getGameSession()
    const { production } = session

    const { kind } = $derived(job.offer)
    const fill = $derived(session.colorOf(session.me?.playerId))
    const asks = $derived(
        production.toRetire !== undefined && !production.retired && !production.scraps
    )
</script>

{#if asks}<Giving made={kind} />
{:else}
    {#each production.ways as way (way.key)}
        <WayRow
            {way}
            verb="Make"
            label="Make {aTransporter(kind)}"
            donkeys={fleetRecipe(job.building)?.fromDonkey ? 1 : 0}
            disabled={!production.canMake}
            chosen={production.launching.length > 0 && production.way?.key === way.key}
            onpress={() => production.make(way)}
        >
            {#snippet product()}<Fleet {kind} {fill} width={44} />{/snippet}
        </WayRow>
    {/each}
{/if}

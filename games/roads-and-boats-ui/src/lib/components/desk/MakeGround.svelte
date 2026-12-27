<script lang="ts">
    import { TransporterKind } from '@tabletop/roads-and-boats'
    import { buildingArt } from '$lib/images/art.js'
    import { isJob, type Job } from '$lib/model/productionDesk.svelte.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { buildingName } from '$lib/words/landWords.js'
    import Fleet from '../ui/Fleet.svelte'
    import Ground from './Ground.svelte'
    import Houses from './Houses.svelte'
    import Others from './Others.svelte'
    import Sign from './Sign.svelte'
    import FleetJob from './make/FleetJob.svelte'
    import FleetTools from './make/FleetTools.svelte'
    import Giving from './make/Giving.svelte'
    import GoodsJob from './make/GoodsJob.svelte'
    import GoodsTools from './make/GoodsTools.svelte'
    import ManagerJob from './make/ManagerJob.svelte'
    import ResearchJob from './make/ResearchJob.svelte'
    import ResearchTools from './make/ResearchTools.svelte'
    import SwapRow from './make/SwapRow.svelte'

    let { job }: { job: Job } = $props()

    const session = getGameSession()
    const { production } = session

    const fill = $derived(session.colorOf(session.me?.playerId))
    const title = $derived.by(() => {
        if (isJob(job, 'research')) return 'Research'
        if (isJob(job, 'breeding')) return 'Donkeys'
        if (isJob(job, 'manager')) return 'Manager'
        return buildingName(job.building.type)
    })
    const hasGoods = $derived(session.gameState.goodsOn(job.tile).length > 0)
</script>

{#snippet picture(type: { type: Parameters<typeof buildingName>[0] })}
    <img src={buildingArt(type)} alt={buildingName(type.type)} />
{/snippet}

<Ground tile={job.tile} label={title}>
    {#snippet sky()}
        <Houses tile={job.tile} />
        <Sign>{title}</Sign>
        {#if isJob(job, 'goods')}<GoodsTools />
        {:else if isJob(job, 'fleet')}<FleetTools made={job.offer.kind} />
        {:else if isJob(job, 'breeding')}<FleetTools made={TransporterKind.Donkey} />
        {:else if isJob(job, 'research')}<ResearchTools />{/if}
        <span class="gap"></span>
        <Others tile={job.tile} />
    {/snippet}
    <div class="jobs">
        {#if isJob(job, 'goods')}<GoodsJob />
        {:else if isJob(job, 'fleet')}<FleetJob {job} />
        {:else if isJob(job, 'research')}<ResearchJob />
        {:else if isJob(job, 'manager')}<ManagerJob />
        {:else if isJob(job, 'upgrade')}
            <SwapRow
                verb="Improve"
                disabled={production.ahead.length > 0}
                onpress={() => production.upgrade()}
            >
                {#snippet from()}{@render picture(job.building)}{/snippet}
                {#snippet to()}{@render picture({ type: job.to })}{/snippet}
            </SwapRow>
        {:else if production.toRetire && !production.retired}<Giving
                made={TransporterKind.Donkey}
            />
        {:else}
            <SwapRow
                verb="Breed"
                disabled={!production.canBreed}
                onpress={() => production.breed()}
            >
                {#snippet from()}
                    {#each { length: 2 } as _, index (index)}<Fleet
                            kind={TransporterKind.Donkey}
                            {fill}
                            width={48}
                        />{/each}
                {/snippet}
                {#snippet to()}<Fleet kind={TransporterKind.Donkey} {fill} width={40} />{/snippet}
            </SwapRow>
        {/if}
        {#if production.usedUnattended && hasGoods}
            <p>If you leave these goods here, they are used up when production ends.</p>
        {/if}
    </div>
</Ground>

<style>
    .jobs {
        display: flex;
        flex-direction: column;
        justify-content: center;
        min-height: var(--rb-strip-least, 118px);
        padding: 11px 9px 8px;
    }

    .gap {
        flex: 1;
        margin-left: -6px;
        align-self: stretch;
        pointer-events: none;
    }

    img {
        width: 34px;
        height: 34px;
        border: 2px solid var(--rb-ink);
        border-radius: 3px;
    }

    p {
        align-self: center;
        margin: 4px 0 0;
        padding: 3px 9px;
        border: 1.5px solid var(--rb-ink);
        border-radius: 3px;
        font-size: 14.5px;
        font-weight: 700;
        line-height: 1.1;
        background: var(--rb-paper);
    }

    :global(.rb-plot) .jobs {
        justify-content: flex-start;
        padding: 14px 12px;
    }
</style>

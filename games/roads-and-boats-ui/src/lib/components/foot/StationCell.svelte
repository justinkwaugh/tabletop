<script lang="ts">
    import { Good, TransporterKind } from '@tabletop/roads-and-boats'
    import { buildingArt, goodArt } from '$lib/images/art.js'
    import { isJob, type Station } from '$lib/model/productionDesk.svelte.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { buildingName } from '$lib/words/landWords.js'
    import Fleet from '../ui/Fleet.svelte'
    import Icon from '../ui/Icon.svelte'
    import CellClock from './CellClock.svelte'
    import { inView } from './inView.js'

    let { station, chosen }: { station: Station; chosen: boolean } = $props()

    const session = getGameSession()
    const { production, planning } = session

    const { job, building } = $derived(station)
    const isUnplayed = $derived(
        building !== undefined && planning.unplayed?.buildingIds.has(building.id) === true
    )
    const label = $derived.by(() => {
        if (isJob(job, 'research')) return 'Research'
        if (isJob(job, 'breeding')) return 'Breed donkeys'
        if (building === undefined) return 'Use a manager'
        const name = `the ${buildingName(building.type).toLowerCase()}`
        if (job === undefined) return `Done with ${name}`
        return isJob(job, 'upgrade') ? `Improve ${name}` : `Make in ${name}`
    })
    const mark = $derived.by(() => {
        if (job === undefined) return 'check'
        return isJob(job, 'upgrade') ? 'up' : undefined
    })
</script>

<button
    type="button"
    class:done={job === undefined}
    aria-pressed={chosen}
    {@attach inView(chosen)}
    aria-label="{label}{isUnplayed ? ', waits for others' : ''}"
    title={label}
    onclick={() => {
        session.map.seek()
        production.goTo(station)
    }}
>
    {#if building}
        <img src={buildingArt(building)} alt="" />
    {:else if isJob(job, 'research')}<img src={goodArt(Good.Paper)} alt="" />
    {:else if isJob(job, 'manager')}<img src={goodArt(Good.Manager)} alt="" />
    {:else}
        <span class="pair">
            {#each { length: 2 } as _, index (index)}<Fleet
                    kind={TransporterKind.Donkey}
                    fill={session.colorOf(session.me?.playerId)}
                    width={20}
                />{/each}
        </span>
    {/if}
    {#if isUnplayed}<CellClock />{/if}
    {#if mark}<span class="mark"><Icon name={mark} size={12} weight={4.4} /></span>{/if}
</button>

<style>
    button {
        position: relative;
        display: grid;
        flex: none;
        place-items: center;
        width: 47px;
        height: 47px;
        border-radius: 4px;
        touch-action: manipulation;
    }

    img {
        width: 41px;
        height: 41px;
        border: 2px solid var(--rb-ink);
        border-radius: 3px;
    }

    button[aria-pressed='true'] {
        background: var(--rb-ink);
    }

    [aria-pressed='true'] img {
        border-color: #fff;
    }

    button:focus-visible {
        outline: 3px solid var(--rb-quiet);
        outline-offset: 1px;
    }

    .done:not([aria-pressed='true']) img {
        opacity: 0.5;
    }

    .pair {
        display: flex;
        width: 44px;
        height: 41px;
        align-items: center;
        padding: 2px;
        border: 2px solid var(--rb-ink);
        border-radius: 3px;
        background: var(--rb-paper);
    }

    .pair > :global(svg + svg) {
        margin-left: -12px;
    }

    .mark {
        position: absolute;
        top: -5px;
        right: -5px;
        display: grid;
        place-items: center;
        width: 19px;
        height: 19px;
        border: 2px solid var(--rb-ink);
        border-radius: 50%;
        color: var(--rb-ink);
        background: var(--rb-paper);
    }
</style>

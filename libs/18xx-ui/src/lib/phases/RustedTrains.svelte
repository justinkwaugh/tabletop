<script lang="ts">
    import type { StationAppearance } from '../maps/stationPresentation.js'
    import CompanyToken from '../tokens/CompanyToken.svelte'
    import TrainBadge from '../trains/TrainBadge.svelte'
    import type { RustedTrainKind } from './rustedTrains.js'

    let {
        kinds,
        stations,
        trainName,
        trainColors
    }: {
        kinds: readonly RustedTrainKind[]
        stations: Readonly<Record<string, StationAppearance>>
        trainName: (definitionId: string) => string
        trainColors: Readonly<Record<string, string>>
    } = $props()
</script>

{#each kinds as kind (kind.definitionId)}<span class="kind"
        ><TrainBadge
            name={trainName(kind.definitionId)}
            color={trainColors[kind.definitionId]}
        />{' '}rusted{#if kind.holders.length}:{/if}{#each kind.holders as holder, index (index)}{' '}<span
                class="holder"
                >{#if holder.companyId && stations[holder.companyId]}<CompanyToken
                        appearance={stations[holder.companyId]}
                        size={14}
                    />{/if}{holder.name}{#if holder.count > 1}{` ×${holder.count}`}{/if}{#if index < kind.holders.length - 1},{/if}</span
            >{/each}</span
    >{/each}

<style>
    .kind {
        --train-badge-font: 1em;
    }
    .kind + .kind {
        margin-left: 0.75em;
    }
    .holder {
        white-space: nowrap;
    }
    .holder > :global(svg) {
        display: inline-block;
        width: 1.167em;
        height: 1.167em;
        margin-right: 0.25em;
        vertical-align: -0.2em;
    }
</style>

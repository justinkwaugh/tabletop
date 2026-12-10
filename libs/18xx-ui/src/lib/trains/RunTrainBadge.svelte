<script lang="ts">
    import TrainBadge from './TrainBadge.svelte'
    import { attachedStockPrefix } from './trainGroups.js'
    let {
        definitionId,
        attachedDefinitionIds = [],
        leased = false,
        obsolete = false,
        name,
        colors
    }: {
        definitionId: string
        attachedDefinitionIds?: readonly string[]
        leased?: boolean
        obsolete?: boolean
        name: (definitionId: string) => string
        colors: Readonly<Record<string, string>>
    } = $props()
</script>

<span class="run-train"
    ><TrainBadge
        name={name(definitionId)}
        color={colors[definitionId]}
        {obsolete}
    />{#if leased}<span class="leased" title="Leased from the bank for this run">leased</span
        >{/if}{#each attachedDefinitionIds as stockId, index (index)}<span
            class="attached"
            title={`${name(stockId)} attached`}
            >{attachedStockPrefix(name(stockId))}<TrainBadge
                name={name(stockId)}
                color={colors[stockId]}
            /></span
        >{/each}</span
>

<style>
    .run-train {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        white-space: nowrap;
    }
    .leased {
        font-size: 10px;
        font-weight: 600;
        letter-spacing: 0.04em;
        text-transform: uppercase;
        opacity: 0.75;
    }
    .attached {
        display: inline-flex;
        align-items: center;
        gap: 2px;
        margin-left: 3px;
        color: var(--rail-muted, #817565);
        font-weight: 600;
    }
</style>

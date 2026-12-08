<script lang="ts">
    import TrainBadge from './TrainBadge.svelte'
    import { attachedStockPrefix, trainGroups } from './trainGroups.js'
    let {
        definitionIds,
        attachments = [],
        name,
        colors
    }: {
        definitionIds: readonly string[]
        /** Each train's attached rolling stock, by its place in ``definitionIds``. */
        attachments?: readonly (readonly string[] | undefined)[]
        name: (definitionId: string) => string
        colors: Readonly<Record<string, string>>
    } = $props()
    const groups = $derived(trainGroups(definitionIds, attachments))
</script>

{#each groups as group, index (index)}{#if group.count >= 3}<span class="counted"
            >{group.count}×<TrainBadge
                name={name(group.definitionId)}
                color={colors[group.definitionId]}
            /></span
        >{:else if group.attachedDefinitionIds}<span
            class="attached"
            title={`${name(group.definitionId)} with ${group.attachedDefinitionIds.map(name).join(', ')} attached`}
            ><TrainBadge
                name={name(group.definitionId)}
                color={colors[group.definitionId]}
            />{#each group.attachedDefinitionIds as stockId, stockIndex (stockIndex)}{attachedStockPrefix(
                    name(stockId)
                )}<TrainBadge name={name(stockId)} color={colors[stockId]} />{/each}</span
        >{:else}{#each { length: group.count }, copy (copy)}<TrainBadge
                name={name(group.definitionId)}
                color={colors[group.definitionId]}
            />{/each}{/if}{/each}

<style>
    .counted,
    .attached {
        display: inline-flex;
        align-items: center;
        gap: 0.15em;
        white-space: nowrap;
    }
</style>

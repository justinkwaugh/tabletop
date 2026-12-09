<script lang="ts">
    import TrainBadge from './TrainBadge.svelte'
    import { attachedStockPrefix, trainGroups } from './trainGroups.js'
    let {
        definitionIds,
        attachments = [],
        name: trainName,
        colors,
        perCertificate = () => 1
    }: {
        definitionIds: readonly string[]
        /** Each train's attached rolling stock, by its place in ``definitionIds``. */
        attachments?: readonly (readonly string[] | undefined)[]
        name: (definitionId: string) => string
        colors: Readonly<Record<string, string>>
        /** How many trains a certificate holds, shown once by its count, as 1839's 2×L2+. */
        perCertificate?: (definitionId: string) => number
    } = $props()
    const name = (definitionId: string) => {
        const count = perCertificate(definitionId)
        return count > 1 ? `${count}×${trainName(definitionId)}` : trainName(definitionId)
    }
    // A certificate's trains are one badge: a list of its trains counts its certificates.
    const groups = $derived(
        trainGroups(definitionIds, attachments).map((group) =>
            group.attachedDefinitionIds
                ? group
                : { ...group, count: Math.ceil(group.count / perCertificate(group.definitionId)) }
        )
    )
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

<script lang="ts">
    import TrainBadge from './TrainBadge.svelte'
    import type { FactTrain } from '../session/titlePresentation.js'
    import type { EighteenXXSessionView } from '../session/eighteenXXSession.svelte.js'

    let { session, trains }: { session: EighteenXXSessionView; trains: readonly FactTrain[] } =
        $props()
</script>

<span class="trains"
    >{#each trains as train, index (index)}<TrainBadge
            name={session.trainDepot.trainDefinition(train.definitionId).name}
            color={session.presentation.trainColors[train.definitionId]}
            obsolete={train.obsolete}
        />{/each}</span
>

<style>
    .trains {
        display: inline-flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 3px;
        vertical-align: middle;
    }
</style>

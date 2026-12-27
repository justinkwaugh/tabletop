<script lang="ts">
    import {
        EMPIRE_ADJECTIVES,
        PieceKind,
        REGION_NAMES,
        TaskKind,
        UnitKind,
        cardDefinition,
        isCylinder
    } from '@tabletop/pax-pamir'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { destinationRow } from '$lib/utils/describe.js'
    import StoryParts from '../story/StoryParts.svelte'
    import CardName from '../story/CardName.svelte'
    import Panel from './Panel.svelte'
    import PieceChoices from './PieceChoices.svelte'

    const session = getGameSession()
    const task = $derived(session.placing)
    const moves = $derived(session.placeSources.length > 0)
    const empire = $derived(session.myState?.loyalty)
    const region = $derived(
        task?.kind === TaskKind.Place ? cardDefinition(task.cardId).region : undefined
    )
    // Whether the unit to place is a bought cylinder.
    const bought = $derived(
        task?.kind === TaskKind.PlaceBought &&
            (task.to.kind === PieceKind.Army || task.to.kind === PieceKind.Road)
    )
</script>

{#snippet leave()}
    <button
        type="button"
        class="pp-button quiet"
        disabled={!session.canAct}
        onclick={() => session.leaveUnits()}>Leave them where they are</button
    >
{/snippet}

{#if task && empire}
    <Panel buttons={session.mayLeaveUnits ? leave : undefined}>
        {#snippet prompt()}
            {#if task.kind === TaskKind.PlaceBought}
                Choose a {bought ? 'cylinder' : 'cube'} to move to <StoryParts
                    row={destinationRow(task.to)}
                />.
            {:else if task.kind === TaskKind.PlaceGift || !region}
                Choose a cube to move to the gift.
            {:else if moves && !session.movedPiece}
                {#if task.unit === UnitKind.Road}
                    Choose a cylinder to move, as a road from {REGION_NAMES[region]}.
                {:else if task.unit === UnitKind.Spy}
                    Choose a cube to move to <CardName cardId={task.cardId} /> as a spy.
                {:else if task.unit === UnitKind.Army}
                    Choose a cylinder to move to {REGION_NAMES[region]} as an army.
                {:else}
                    Choose a cube to move to {REGION_NAMES[region]} as a tribe.
                {/if}
            {:else}
                Choose where to build {EMPIRE_ADJECTIVES[empire] === 'Afghan' ? 'an' : 'a'}
                {EMPIRE_ADJECTIVES[empire]} road from {REGION_NAMES[region]}.
            {/if}
        {/snippet}
        {#snippet detail()}
            {#if bought || (task.kind === TaskKind.Place && isCylinder(task.unit))}
                {#if moves}
                    All {session.gameState.poolOf(empire)}
                    {EMPIRE_ADJECTIVES[empire]} cylinders are in play.
                {/if}
            {:else}
                All ten of your cubes are in play.
            {/if}
            {#if session.mayLeaveUnits}You may also move none.{/if}
            {#if session.openConnections.size > 0}
                Press a marked connection on the map.
            {/if}
            {#if task.kind === TaskKind.Place && task.count > 1}
                {task.count} to place.
            {/if}
        {/snippet}
        {#if moves}
            <PieceChoices
                pieces={session.placeSources}
                chosen={session.openConnections.size > 0 ? session.movedPiece : undefined}
            />
        {/if}
    </Panel>
{/if}

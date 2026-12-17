<script lang="ts">
    import type { Color } from '@tabletop/common'
    import {
        NationStatus,
        treatyNationId,
        type NationId,
        type HydratedUrGameState
    } from '@tabletop/ur-1830-bc'
    import NationCard from './NationCard.svelte'
    import { onDestroy } from 'svelte'

    // The independent nations, in the alphabetical order they are divided, the dissolved last.
    let {
        gameState,
        colorOf,
        nameOf,
        onSpotlight
    }: {
        gameState: HydratedUrGameState
        colorOf: (playerId: string) => Color | undefined
        nameOf: (playerId: string) => string
        onSpotlight?: (nationId: NationId | undefined) => void
    } = $props()

    onDestroy(() => onSpotlight?.(undefined))

    const treaty = $derived(gameState.division ? treatyNationId(gameState) : undefined)
    const nations = $derived([
        ...gameState.nations.filter((nation) => nation.status !== NationStatus.Dissolved),
        ...gameState.nations.filter((nation) => nation.status === NationStatus.Dissolved)
    ])
</script>

<div class="nations">
    {#each nations as nation (nation.id)}
        <NationCard
            {gameState}
            nationId={nation.id}
            {colorOf}
            {nameOf}
            treaty={nation.id === treaty}
            {onSpotlight}
        />
    {/each}
</div>

<style>
    .nations {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
        gap: 10px;
    }
</style>

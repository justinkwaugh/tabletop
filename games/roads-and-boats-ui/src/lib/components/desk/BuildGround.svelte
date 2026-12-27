<script lang="ts">
    import {
        BUILDING_TYPES,
        BuildingType,
        MIXTURES,
        WorkKind,
        goodsOf,
        type Mixture,
        type SchoolSite,
        type TileId
    } from '@tabletop/roads-and-boats'
    import { buildingArt } from '$lib/images/art.js'
    import { LineKind } from '$lib/model/constructionDesk.svelte.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { oreWords } from '$lib/words/goodWords.js'
    import { buildingName, holderName } from '$lib/words/landWords.js'
    import GoodsRow from '../ui/GoodsRow.svelte'
    import Holder from '../ui/Holder.svelte'
    import Price from '../ui/Price.svelte'
    import Segments from '../ui/Segments.svelte'
    import BuildCard from './BuildCard.svelte'
    import Ground from './Ground.svelte'
    import Houses from './Houses.svelte'
    import Others from './Others.svelte'
    import Sign from './Sign.svelte'

    let { tile }: { tile: TileId } = $props()

    const session = getGameSession()
    const { construction } = session

    const LINES: Record<LineKind, string> = {
        [LineKind.Ways]: 'Roads',
        [LineKind.PowerLines]: 'Power lines',
        [LineKind.Walls]: 'Walls',
        [LineKind.Demolition]: 'Break wall'
    }
    const REPAIRS = {
        [WorkKind.Shaft]: { name: 'New shaft', label: 'New shaft for' },
        [WorkKind.Strengthening]: { name: 'Strengthen', label: 'Strengthen' },
        [WorkKind.Bombing]: { name: 'Bomb', label: 'Bomb' }
    }
    const cards = $derived(
        [
            ...construction.plans.map((plan) => ({ building: plan.building, plan })),
            ...construction.wished.map((building) => ({ building, plan: undefined }))
        ].toSorted(
            (a, b) => BUILDING_TYPES.indexOf(a.building) - BUILDING_TYPES.indexOf(b.building)
        )
    )
    const asks = $derived(construction.mixtures.length + construction.schools.length > 0)

    const oreOf = (mixture: Mixture) => goodsOf(MIXTURES[mixture].ore)
    const schoolArt = (school: SchoolSite) =>
        buildingArt({ type: BuildingType.BusinessSchool, school })
</script>

<Ground {tile} label="Building">
    {#snippet sky()}
        <Houses {tile} />
        {#if construction.payers.length > 1}
            <Segments
                label="Pay from"
                options={construction.payers}
                chosen={construction.payer}
                name={(holder) => holderName(session.gameState, holder)}
                onchoose={(payer) => construction.payFrom(payer)}
                >{#snippet children(holder)}<Holder {holder} width={32} laden />{/snippet}</Segments
            >
        {/if}
        <span class="gap"></span>
        <Others {tile} />
    {/snippet}
    <div class="build">
        {#if asks}
            <div class="kinds">
                {#each construction.mixtures as mixture (mixture)}
                    <button
                        type="button"
                        class="rb-button"
                        aria-label={oreWords(oreOf(mixture))}
                        onclick={() => construction.chooseMixture(mixture)}
                        ><GoodsRow goods={oreOf(mixture)} size={32} /></button
                    >
                {/each}
                {#each construction.schools as school (school)}
                    <button
                        type="button"
                        class="rb-button"
                        aria-label="Business school, {school}"
                        onclick={() => construction.buildSchool(school)}
                        ><img src={schoolArt(school)} alt="" /></button
                    >
                {/each}
            </div>
        {:else}
            {#if construction.lineKinds.length > 0}
                <div class="lines" role="group" aria-label="What to build on the map">
                    {#each construction.lineKinds as kind (kind)}
                        {@const price = construction.priceOf(kind)}
                        <button
                            type="button"
                            class="rb-button"
                            aria-pressed={construction.lineKind === kind &&
                                construction.lines.length > 0}
                            onclick={() => construction.showLines(kind)}
                            >{LINES[kind]}{#if price}<Price cost={[price]} size={19} />{/if}</button
                        >
                    {/each}
                </div>
            {/if}
            {#if cards.length + construction.repairs.length > 0}
                <div class="cards">
                    {#each construction.repairs as work (`${work.kind} ${work.buildingId}`)}
                        {@const building = session.gameState.building(work.buildingId).type}
                        {@const { name, label } = REPAIRS[work.kind]}
                        <BuildCard
                            {building}
                            {name}
                            label="{label} the {buildingName(building).toLowerCase()}"
                            cost={work.cost}
                            chosen={construction.shaft === work}
                            onpress={() => construction.repair(work)}
                        />
                    {/each}
                    {#each cards as { building, plan } (building)}
                        <BuildCard
                            {building}
                            pale={plan === undefined}
                            chosen={plan
                                ? construction.project === building
                                : construction.wish === building}
                            onpress={() =>
                                plan
                                    ? construction.choosePlan(plan)
                                    : construction.wishFor(building)}
                        />
                    {/each}
                </div>
            {:else}
                <span class="none"
                    ><Sign
                        >{session.gameState.buildingsOn(tile).length > 0
                            ? 'There is no room for another building'
                            : 'Nothing can be built on this tile'}</Sign
                    ></span
                >
            {/if}
        {/if}
    </div>
</Ground>

<style>
    .build {
        display: flex;
        flex-direction: column;
        justify-content: center;
        gap: 8px;
        min-height: var(--rb-strip-least, 118px);
        padding: 13px 0 8px;
    }

    .gap {
        flex: 1;
        margin-left: -6px;
        align-self: stretch;
        pointer-events: none;
    }

    .lines,
    .cards,
    .kinds {
        display: flex;
        flex: none;
        gap: 6px;
        padding: 0 9px;
    }

    .lines button {
        flex: 1;
        gap: 6px;
        min-height: 42px;
        padding: 0 6px;
    }

    .cards {
        overflow-x: auto;
        scrollbar-width: none;
    }

    .kinds {
        flex-wrap: wrap;
        justify-content: center;
    }

    .kinds img {
        width: 52px;
        height: 52px;
        border-radius: 3px;
    }

    .kinds button {
        min-height: 60px;
    }

    .none {
        align-self: center;
    }

    :global(.rb-plot) .build {
        justify-content: flex-start;
        padding: 14px 0;
    }

    :global(.rb-plot) .lines {
        flex-wrap: wrap;
    }

    :global(.rb-plot) .lines button {
        flex: 1 0 42%;
    }

    :global(.rb-plot) .cards {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        overflow: visible;
    }
</style>

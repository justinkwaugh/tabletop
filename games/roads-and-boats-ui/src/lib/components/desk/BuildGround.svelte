<script lang="ts">
    import {
        BUILDING_TYPES,
        BuildingType,
        IRRIGATION_BRICK,
        MIXTURES,
        Terrain,
        WorkKind,
        goodsOf,
        type Mixture,
        type SchoolSite,
        type TileId
    } from '@tabletop/roads-and-boats'
    import { buildingArt } from '$lib/images/art.js'
    import { LineKind } from '$lib/model/constructionDesk.svelte.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { goodsWords } from '$lib/words/goodWords.js'
    import { buildingName, holderName } from '$lib/words/landWords.js'
    import GoodsRow from '../ui/GoodsRow.svelte'
    import Holder from '../ui/Holder.svelte'
    import Price from '../ui/Price.svelte'
    import Segments from '../ui/Segments.svelte'
    import Bench from './Bench.svelte'
    import BuildCard from './BuildCard.svelte'
    import Ground from './Ground.svelte'
    import Houses from './Houses.svelte'
    import OnTile from './OnTile.svelte'
    import Sign from './Sign.svelte'
    import TileSign from './TileSign.svelte'
    import { intoSight } from './intoSight.js'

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
    const isHeld = $derived(construction.ahead.length > 0)
    const asks = $derived(construction.mixtures.length + construction.schools.length > 0)

    const oreOf = (mixture: Mixture) => goodsOf(MIXTURES[mixture].ore)
    const schoolArt = (school: SchoolSite) =>
        buildingArt({ type: BuildingType.BusinessSchool, school })
</script>

<Ground {tile} label="Building">
    {#snippet sky()}
        <Houses {tile} />
        <TileSign {tile} />
    {/snippet}
    <OnTile {tile} small />
    <Bench>
        {#snippet options()}
            {#if construction.payers.length > 1}
                <Segments
                    label="Pay from"
                    options={construction.payers}
                    chosen={construction.payer}
                    name={(holder) => holderName(session.gameState, holder)}
                    onchoose={(payer) => construction.payFrom(payer)}
                    >{#snippet children(holder)}<Holder
                            {holder}
                            width={32}
                            laden={construction.payers.length > 2}
                        />{/snippet}</Segments
                >
            {/if}
        {/snippet}
        {#if asks}
            <div class="kinds" {@attach intoSight}>
                {#each construction.mixtures as mixture (mixture)}
                    <button
                        type="button"
                        class="rb-button"
                        aria-label={goodsWords(oreOf(mixture))}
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
                            disabled={isHeld}
                            onclick={() => construction.showLines(kind)}
                            >{LINES[kind]}{#if price}<Price cost={[price]} size={17} />{/if}</button
                        >
                    {/each}
                </div>
            {/if}
            {#if construction.plans.length + construction.repairs.length > 0}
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
                            disabled={isHeld}
                            onpress={() => construction.repair(work)}
                        />
                    {/each}
                    {#each construction.plans as plan (plan.building)}
                        <BuildCard
                            building={plan.building}
                            chosen={construction.project === plan.building}
                            disabled={isHeld}
                            onpress={() => construction.choosePlan(plan)}
                        />
                    {/each}
                </div>
            {:else if session.land.terrain(tile) === Terrain.Desert}
                <span class="none"
                    ><Sign
                        >Only roads and walls can be built in a desert{session.gameState.irrigated
                            ? ''
                            : ` until brick ${IRRIGATION_BRICK} is laid`}</Sign
                    ></span
                >
            {:else if session.gameState.buildingsOn(tile).length > 0}
                <span class="none"><Sign>There is no room for another building</Sign></span>
            {/if}
        {/if}
    </Bench>
</Ground>

<style>
    .lines,
    .cards,
    .kinds {
        display: flex;
        flex: none;
        gap: 6px;
    }

    .lines button {
        flex: 1 1 auto;
        gap: 4px;
        min-width: min-content;
        min-height: 42px;
        padding: 0 4px;
        font-size: 15.5px;
    }

    .cards {
        margin-inline: -9px;
        padding-inline: 9px;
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

    :global(.rb-plot) .lines {
        flex-wrap: wrap;
    }

    :global(.rb-plot) .lines button {
        flex: 1 0 42%;
        gap: 6px;
        font-size: 16.5px;
    }

    :global(.rb-plot) .cards {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        margin: 0;
        padding: 0;
        overflow: visible;
    }
</style>

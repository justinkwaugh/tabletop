<script lang="ts">
    import { BuildingType, Good, type Building, type TileId } from '@tabletop/roads-and-boats'
    import { buildingArt, goodArt } from '$lib/images/art.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { buildingName, buildingNote } from '$lib/words/landWords.js'
    import Icon from '../ui/Icon.svelte'

    let { tile }: { tile: TileId } = $props()

    const session = getGameSession()
    const { production } = session

    const buildings = $derived(session.gameState.buildingsOn(tile))

    function jobAt({ id }: Building) {
        return production.jobs.find((job) => 'building' in job && job.building.id === id)
    }
</script>

{#snippet picture(building: Building)}
    <img
        class:rig={building.type === BuildingType.Mine}
        src={buildingArt(building)}
        alt={[buildingName(building.type), buildingNote(building)].filter(Boolean).join(', ')}
    />
{/snippet}

{#each buildings as building (building.id)}
    {@const job = jobAt(building)}
    <span class="house">
        {#if job && session.cargo.hand}
            <button
                type="button"
                aria-label="Back to the {buildingName(building.type).toLowerCase()}"
                onclick={() => production.take(job)}
                >{@render picture(building)}<span class="back"><Icon name="right" size={15} /></span
                ></button
            >
        {:else}{@render picture(building)}{/if}
        {#if building.strengthened}<span class="strong"><Icon name="check" size={13} /></span>{/if}
    </span>
    {#if building.ore}
        <span class="ore">
            <img src={goodArt(Good.Gold)} alt="gold" />{building.ore.gold}
            <img src={goodArt(Good.Iron)} alt="iron" />{building.ore.iron}
        </span>
    {/if}
{/each}

<style>
    .house {
        position: relative;
        flex: none;
    }

    .house img {
        display: block;
        width: 44px;
        height: 44px;
        border: 2px solid var(--rb-ink);
        border-radius: 3px;
        box-shadow: 3px 2px 0 rgb(29 23 19 / 55%);
    }

    .house .rig {
        width: auto;
        height: 60px;
        margin-bottom: -3px;
        border: 0;
        box-shadow: none;
    }

    button {
        position: relative;
        display: block;
        outline: 3px solid #fff;
        outline-offset: 0;
    }

    .back,
    .strong {
        position: absolute;
        top: -7px;
        right: -8px;
        display: grid;
        place-items: center;
        width: 21px;
        height: 21px;
        border: 2px solid var(--rb-ink);
        border-radius: 50%;
        background: var(--rb-paper);
    }

    .strong {
        top: auto;
        right: auto;
        bottom: 2px;
        left: -6px;
    }

    .ore {
        display: flex;
        align-items: center;
        gap: 4px;
        height: 32px;
        margin-bottom: 12px;
        padding: 0 7px 0 5px;
        border: 2px solid var(--rb-ink);
        border-radius: 3px;
        font: 900 18px/1 var(--rb-cut);
        background: var(--rb-paper);
    }

    .ore img {
        width: 19px;
        height: 19px;
        border-radius: 2px;
    }
</style>

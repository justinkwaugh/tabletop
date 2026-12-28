<script lang="ts">
    import {
        BUILDINGS,
        BuildingType,
        GOODS_RECIPES,
        Good,
        PRIMARY_PRODUCTS,
        TRANSPORTER_RECIPES,
        TransporterKind,
        WOOD
    } from '@tabletop/roads-and-boats'
    import { SITE_WORDS, mostGoodsPerTurn } from '$lib/aid/buildingGroups.js'
    import { buildingArt } from '$lib/images/art.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Fleet from '../ui/Fleet.svelte'
    import Icon from '../ui/Icon.svelte'
    import Price from '../ui/Price.svelte'
    import Ingredients from './Ingredients.svelte'
    import ResearchMark from './ResearchMark.svelte'

    let { type }: { type: BuildingType } = $props()

    const session = getGameSession()
    const fill = $derived(session.colorOf(session.me?.playerId))

    const building = $derived(BUILDINGS[type])
    const site = $derived(SITE_WORDS[building.site])
    const product = $derived(PRIMARY_PRODUCTS[type])
    const recipes = $derived(GOODS_RECIPES[type] ?? [])
    const vehicle = $derived(TRANSPORTER_RECIPES[type])
    const most = $derived(mostGoodsPerTurn(type))
</script>

{#snippet into()}<Icon name="right" size={17} weight={3} />{/snippet}

<li>
    <img src={buildingArt({ type })} alt="" />
    <b>{building.name}</b>
    <Price cost={building.cost} size={20} />
    <div class="made">
        {#if product}
            {@render into()}<Price cost={[{ good: product, count: 1 }]} size={20} />
        {:else if type === BuildingType.Mine}
            {@render into()}<Price cost={[{ good: Good.Gold, count: 1 }]} size={20} />
            <span>or</span><Price cost={[{ good: Good.Iron, count: 1 }]} size={20} />
        {:else if type === BuildingType.PowerPlant}
            <Ingredients inputs={[{ goods: WOOD, count: 1 }]} />
            <span>doubles producers on its power lines</span>
        {/if}
        {#each recipes as { inputs, output } (output.good)}
            <span class="recipe"
                ><Ingredients {inputs} />{@render into()}<Price cost={[output]} size={20} /></span
            >
        {/each}
        {#if vehicle}
            <span class="recipe">
                {#if vehicle.fromDonkey}<Fleet
                        kind={TransporterKind.Donkey}
                        {fill}
                        width={26}
                    />{/if}
                <Ingredients inputs={vehicle.inputs} />{@render into()}<Fleet
                    kind={vehicle.makes}
                    {fill}
                    width={32}
                /></span
            >
        {/if}
        {#if site}<span>{site}</span>{/if}
        {#if building.research}<span class="need"
                ><ResearchMark subject={building.research} isNeed /></span
            >{/if}
        {#if most}<span class="most">{most > 1 ? 'up to ' : ''}{most} a turn</span>{/if}
    </div>
</li>

<style>
    li {
        display: grid;
        grid-template-columns: 42px minmax(0, 1fr) auto;
        gap: 3px 10px;
        align-items: center;
        padding: 7px 0;
        border-top: 1.5px solid var(--rb-board-low);
    }

    img {
        grid-row: span 2;
        align-self: start;
        width: 42px;
        height: 42px;
        border: 1.5px solid var(--rb-ink);
        border-radius: 3px;
    }

    b {
        font-size: 16.5px;
        font-weight: 800;
        line-height: 1.1;
    }

    .made {
        display: flex;
        flex-wrap: wrap;
        grid-column: 2 / -1;
        gap: 4px 9px;
        align-items: center;
        font-size: 15px;
        line-height: 1.1;
        color: var(--rb-quiet);
    }

    .made :global(.price),
    .made :global(svg) {
        color: var(--rb-ink);
    }

    .recipe {
        display: inline-flex;
        gap: 6px;
        align-items: center;
        margin-right: 5px;
    }

    .need,
    .most {
        margin-left: auto;
    }

    .need + .most {
        margin-left: 0;
    }
</style>

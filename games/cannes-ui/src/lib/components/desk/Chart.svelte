<script lang="ts">
    import {
        GENRES,
        Good,
        isGenre,
        type Item,
        PEOPLE_PER_CIGAR,
        type Recipe,
        Role
    } from '@tabletop/cannes'
    import cigar from '$lib/images/cigar.webp'
    import { RECIPES } from '$lib/model/recipeParts.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { counted, GENRE_NAMES, itemName, stockWords, titled } from '$lib/words/itemWords.js'
    import ItemArt from '../ui/ItemArt.svelte'
    import NetworkPanel from './NetworkPanel.svelte'
    import RecipeCell from './RecipeCell.svelte'
    import ReleaseCell from './ReleaseCell.svelte'
    import Reviewer from './Reviewer.svelte'
    import ShipPanel from './ShipPanel.svelte'
    import SupplyCell from './SupplyCell.svelte'

    const session = getGameSession()
    const { layout } = session

    const GAP = 5
    const RAW = [Good.People, Good.Beer, Good.Chip]
    const MADE = [Good.Star, Good.Computer, Good.Script, Good.Effects]
    const FULL_NAMES_FROM = 28

    let blockWidth = $state(0)
    const columns = $derived(layout.compact ? 4 : 2)
    const size = $derived.by(() => {
        const cell = (blockWidth - GAP * (columns - 1)) / columns
        const edges = layout.compact || layout.fine ? 31 : 33
        const most = layout.sideways ? 16 : layout.compact ? 19 : 36
        return Math.min(Math.max(Math.floor((cell - edges) / 3), 15), most)
    })
    const supplySize = $derived(layout.compact ? size : Math.min(Math.round(size * 1.7), 46))

    const nameOf = (item: Item) => {
        if (isGenre(item)) return GENRE_NAMES[item]
        if (item === Good.Effects && size < FULL_NAMES_FROM) return 'Effects'
        return titled(itemName(item))
    }
</script>

{#snippet recipeCell(item: Item, recipe: Recipe | undefined)}
    {@const workshop = session.workshops.find(({ recipe }) => recipe.output === item)}
    {#if recipe}
        <RecipeCell
            {item}
            name={nameOf(item)}
            words="Make {counted(item, 1)} from {stockWords(recipe.inputs)}"
            inputs={recipe.inputs}
            held={session.me?.schedule[item] ?? 0}
            {size}
            inNetwork={workshop !== undefined}
            isReady={session.producing && workshop?.ready !== undefined}
            press={() => session.make(item)}
            >{#snippet output()}<ItemArt {item} {size} />{/snippet}</RecipeCell
        >
    {/if}
{/snippet}

<div
    class="chart"
    class:rows={layout.compact}
    class:fine={layout.fine}
    class:tiny={layout.small && !layout.sideways}
    class:sideways={layout.sideways}
>
    <div class="block raw" bind:clientWidth={blockWidth}>
        {#each RAW as good (good)}<SupplyCell {good} size={supplySize} />{/each}
        <RecipeCell
            name={size < FULL_NAMES_FROM ? 'Cigar' : 'Place a cigar'}
            words="Place a cigar for {counted(Good.People, PEOPLE_PER_CIGAR)}"
            inputs={{ people: PEOPLE_PER_CIGAR }}
            {size}
            inNetwork={session.hasRole(Role.Golf)}
            isReady={session.canCigar}
            isChosen={session.chosen('cigar') ?? false}
            oneLine={layout.compact}
            press={() => session.takeCigar()}
            >{#snippet output()}<img
                    src={cigar}
                    width={size}
                    height={Math.round(size / 5)}
                    alt=""
                />{/snippet}</RecipeCell
        >
    </div>
    <div class="block">
        {#each MADE as good (good)}{@render recipeCell(good, RECIPES.get(good))}{/each}
    </div>
    <div class="block">
        {#each GENRES as genre (genre)}{@render recipeCell(genre, RECIPES.get(genre))}{/each}
        <ReleaseCell />
    </div>
    {#if session.networking}
        {#if !layout.compact}<NetworkPanel />{/if}
    {:else}
        {#if !layout.compact && (session.hasRole(Role.Reviewer) || !session.offersShip)}<Reviewer
            />{/if}
        {#if session.offersShip}<ShipPanel />{/if}
    {/if}
</div>

<style>
    /* As tall in every step, whatever stands beside the goods. */
    .chart {
        display: flex;
        gap: 10px;
        width: 100%;
        min-height: 157px;
    }

    .block {
        display: grid;
        flex: 100 1 0;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        grid-auto-rows: 72px;
        gap: 5px;
        max-width: 340px;
    }

    .fine {
        gap: 8px;
    }

    .rows {
        display: grid;
        gap: 4px;
        max-width: 600px;
        min-height: 0;
        margin-inline: auto;
    }

    .rows .block {
        grid-template-columns: repeat(4, minmax(0, 1fr));
        grid-auto-rows: 42px;
        max-width: none;
    }

    .rows .raw {
        grid-auto-rows: 32px;
    }

    .tiny .raw {
        grid-template-columns: 1.3fr 1fr 1fr 1.1fr;
    }

    .sideways {
        gap: 3px;
    }

    .sideways .block {
        grid-auto-rows: 38px;
    }

    .sideways .raw {
        grid-auto-rows: 27px;
    }
</style>

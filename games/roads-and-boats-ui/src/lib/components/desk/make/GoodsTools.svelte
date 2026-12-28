<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { goodName } from '$lib/words/goodWords.js'
    import GoodTile from '../../ui/GoodTile.svelte'
    import Segments from '../../ui/Segments.svelte'

    const { production } = getGameSession()
</script>

{#if production.offers.length > 1}
    <Segments
        label="Make"
        options={production.offers}
        chosen={production.offer}
        name={({ recipe }) => goodName(recipe.output.good, 2)}
        onchoose={({ recipe }) => production.chooseRecipe(recipe.output.good)}
        >{#snippet children({ recipe })}<GoodTile
                good={recipe.output.good}
                size={30}
                flat
            />{/snippet}</Segments
    >
{/if}

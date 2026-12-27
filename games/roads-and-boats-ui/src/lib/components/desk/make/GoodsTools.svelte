<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { goodName } from '$lib/words/goodWords.js'
    import { holderName } from '$lib/words/landWords.js'
    import GoodTile from '../../ui/GoodTile.svelte'
    import Holder from '../../ui/Holder.svelte'
    import Segments from '../../ui/Segments.svelte'
    import Stepper from '../../ui/Stepper.svelte'

    const session = getGameSession()
    const { production } = session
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
{#if production.offer && production.offer.times > 1}
    <Stepper
        label="Times"
        value={production.times}
        min={1}
        max={production.offer.times}
        onchange={(times) => production.setTimes(times)}>Times</Stepper
    >
{/if}
{#if production.outlets.length > 1}
    <Segments
        label="Put on"
        options={production.outlets}
        chosen={production.outlet}
        name={(holder) => holderName(session.gameState, holder)}
        onchoose={(outlet) => production.putInto(outlet)}
        >{#snippet children(holder)}<Holder {holder} width={32} laden />{/snippet}</Segments
    >
{/if}

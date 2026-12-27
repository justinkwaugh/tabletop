<script lang="ts">
    import { paidGoods } from '@tabletop/roads-and-boats'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { goodsWords } from '$lib/words/goodWords.js'
    import type { Way } from '$lib/model/payers.js'
    import Price from '../../ui/Price.svelte'
    import Segments from '../../ui/Segments.svelte'
    import Holder from '../../ui/Holder.svelte'
    import Sign from '../Sign.svelte'

    const { production } = getGameSession()

    const wayName = ({ payment }: Way) => goodsWords(paidGoods(payment))
</script>

{#snippet paid({ payment }: Way)}
    {#each payment as { from, goods } (from)}<Holder holder={from} width={28} /><Price
            cost={goods}
            size={20}
        />{/each}
{/snippet}

{#if production.ways.length > 1}
    <Segments
        label="Price"
        options={production.ways}
        chosen={production.way}
        name={wayName}
        onchoose={(way) => production.payBy(way)}
        >{#snippet children(way)}{@render paid(way)}{/snippet}</Segments
    >
{:else if production.way}<Sign>For {@render paid(production.way)}</Sign>{/if}

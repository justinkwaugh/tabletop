<script lang="ts">
    import { EMPIRE_ADJECTIVES, bandEmpire, cardName, type SpyPlace } from '@tabletop/pax-pamir'
    import { POST_ORDER } from '$lib/model/plans.js'
    import EmpireFlag from '../pieces/EmpireFlag.svelte'
    import Choice from './Choice.svelte'
    import ChoiceRow from './ChoiceRow.svelte'

    // The places on one card, where a press on the card itself would not say which.
    let {
        cardId,
        label,
        places,
        onpress
    }: {
        cardId: number
        label: string
        places: SpyPlace[]
        onpress: (place: SpyPlace) => void
    } = $props()

    const here = $derived(
        places
            .filter((place) => place.cardId === cardId)
            .toSorted((a, b) => POST_ORDER.indexOf(a.post) - POST_ORDER.indexOf(b.post))
    )
</script>

{#if here.length > 0}
    <ChoiceRow label="{label} {cardName(cardId)}:">
        {#each here as place (place.post)}
            {@const empire = bandEmpire(cardId, place.post)}
            <Choice onpress={() => onpress(place)}>
                {#if empire}
                    <EmpireFlag {empire} size={16} />
                    {EMPIRE_ADJECTIVES[empire]} influence
                {:else}
                    The card itself
                {/if}
            </Choice>
        {/each}
    </ChoiceRow>
{/if}

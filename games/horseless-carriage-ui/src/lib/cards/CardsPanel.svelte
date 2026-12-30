<script lang="ts">
    import { QUADRANT_NAMES, type DemandCard } from '@tabletop/horseless-carriage'
    import BeltGroup from '$lib/components/BeltGroup.svelte'
    import Step from '$lib/components/Step.svelte'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { counted } from '$lib/words/counted.js'
    import CardPicture from './CardPicture.svelte'

    const session = getGameSession()
    const { cards } = session

    const clocks = $derived(session.gameState.timecard.flipped ? 0 : (cards.card?.clocks ?? 0))
    const prompt = $derived.by(() => {
        if (!cards.card) return 'Choose a card to add new buyers to the market.'
        const cost =
            clocks > 0 ? ` This card uses up ${counted(clocks, 'hour')} of the time card.` : ''
        if (!cards.quadrant) return `Choose a quadrant of the market for this card.${cost}`
        // A phone has two lines for this, headline and all.
        const other = session.compact ? '' : ' You can still choose a different quadrant.'
        return `This card will go in quadrant ${QUADRANT_NAMES[cards.quadrant]}.${other}${cost}`
    })
    const usable = $derived(cards.hand.filter((card) => cards.isPlayable(card)))
    const later = $derived(cards.hand.filter((card) => !cards.isPlayable(card)))
    // On the low belt of a phone there is a line of words only where there are two kinds.
    const width = $derived(session.compact ? (later.length > 0 ? 52 : 62) : 70)

    function choose(card: DemandCard) {
        cards.chooseCard(card)
        if (cards.card) session.goTo('market')
    }
</script>

<Step headline={['Attract', 'new', 'buyers']} short="New buyers" {prompt}>
    {#snippet buttons()}
        <button
            type="button"
            class="hc-button go"
            disabled={!cards.card || !cards.quadrant || session.busy}
            onclick={() => cards.play()}>Play card</button
        >
    {/snippet}
    {#snippet belt()}
        <BeltGroup title="Your cards">
            {#each usable as card (card.id)}
                <button
                    type="button"
                    class="card"
                    class:chosen={cards.card?.id === card.id}
                    aria-pressed={cards.card?.id === card.id}
                    onclick={() => choose(card)}><CardPicture {card} {width} /></button
                >
            {/each}
        </BeltGroup>
        {#if later.length > 0}
            <BeltGroup title="Available in later years">
                {#each later as card (card.id)}<span class="later"
                        ><CardPicture {card} {width} /></span
                    >{/each}
            </BeltGroup>
        {/if}
    {/snippet}
</Step>

<style>
    .card {
        flex: none;
    }

    .chosen,
    .card:focus-visible {
        outline: 5px solid var(--hc-pick);
    }

    .later {
        opacity: 0.4;
    }

    @media (hover: hover) {
        .card:not(.chosen):hover {
            outline: 3px solid var(--hc-on-belt);
        }
    }
</style>

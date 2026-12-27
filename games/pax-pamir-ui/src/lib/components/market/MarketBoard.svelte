<script lang="ts">
    import { flip } from 'svelte/animate'
    import { prefersReducedMotion } from 'svelte/motion'
    import { MARKET_COLUMNS, MARKET_ROWS, rupeesPerCard } from '@tabletop/pax-pamir'
    import { getCardAnimator } from '$lib/animators/cardAnimator.svelte.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import CardTile from '../cards/CardTile.svelte'
    import Rupees from '../pieces/Rupees.svelte'

    // The market stood on its end: its six prices run down, its two rows side by side, so that
    // cards slide up towards the free ones as others are bought. Those that come and go are the
    // card animator's to move.
    const session = getGameSession()
    const cards = getCardAnimator()
    const perCard = $derived(rupeesPerCard(session.gameState.regime))

    const places = $derived(
        cards.market.map((place) => ({
            ...place,
            key: place.card ? `card-${place.card.cardId}` : `gap-${place.row}-${place.column}`
        }))
    )
    // A press takes one rupee, so a card that has more to give says so.
    function takingNote(cardId: number, taken: number): string | undefined {
        if (session.pressableCards.has(cardId)) return taken > 0 ? 'Take 1 more' : 'Take 1'
        return taken > 0 ? `${taken} taken` : undefined
    }
    const still = $derived(session.restoredSilently || prefersReducedMotion.current)
</script>

<div class="market">
    {#each { length: MARKET_COLUMNS }, column (column)}
        <div class="price" style:grid-row={column + 1}>
            {#if column === 0}
                <span class="free">Free</span>
            {:else}
                <span class="cost">{column * perCard}</span>
                <span class="unit"><Rupees count={column * perCard} size={15} bare /></span>
            {/if}
        </div>
    {/each}
    {#each places as { key, row, column, card } (key)}
        <div
            class="place"
            class:gap={!card}
            style:grid-row={column + 1}
            style:grid-column={row + 2}
            style:--rows={MARKET_ROWS}
            animate:flip={{ duration: still ? 0 : 320 }}
        >
            {#if card}
                {@const taking = session.takingFrom(card.cardId)}
                <div {@attach cards.card('market', card.cardId)}>
                    <CardTile
                        cardId={card.cardId}
                        rupees={taking?.rupees ?? card.rupees}
                        note={taking && takingNote(card.cardId, taking.taken)}
                        quiet={session.acting &&
                            !session.choosingCards &&
                            session.buyProblem(card.cardId) !== undefined}
                    />
                </div>
            {/if}
        </div>
    {/each}
</div>

<style>
    .market {
        display: grid;
        grid-template-columns: 34px repeat(2, minmax(0, 1fr));
        grid-template-rows: repeat(6, minmax(127px, auto));
        gap: 9px 8px;
    }
    .price {
        grid-column: 1;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 2px;
        border-radius: 3px;
        background: var(--pp-wool);
        color: var(--pp-ivory);
    }
    .cost {
        font-family: var(--pp-display);
        font-size: 21px;
        line-height: 1;
    }
    .free {
        writing-mode: vertical-rl;
        transform: rotate(180deg);
        font-family: var(--pp-display);
        font-size: 15px;
        letter-spacing: 0.04em;
    }
    .place {
        min-width: 0;
    }
    .gap {
        border: 1.5px dashed var(--pp-edge);
        border-radius: 3px;
    }
</style>

<script lang="ts">
    import { flip } from 'svelte/animate'
    import { prefersReducedMotion } from 'svelte/motion'
    import { getCardAnimator } from '$lib/animators/cardAnimator.svelte.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import CardTile from '../cards/CardTile.svelte'

    // The cards of a player's hand or tableau laid out in order, as tiles that wrap or run in one
    // line. They settle by themselves; those that come and go are the card animator's to move.
    let {
        playerId,
        hand = false,
        small = false,
        usable = false,
        empty
    }: {
        playerId: string
        hand?: boolean
        small?: boolean
        usable?: boolean
        empty: string
    } = $props()

    const session = getGameSession()
    const cards = getCardAnimator()
    const cardIds = $derived(hand ? cards.hand(playerId) : cards.tableau(playerId))
    const still = $derived(session.restoredSilently || prefersReducedMotion.current)
</script>

{#each cardIds as cardId (cardId)}
    <div class="slot" class:small animate:flip={{ duration: still ? 0 : 260 }}>
        <div {@attach cards.card(hand ? `hand:${playerId}` : `tableau:${playerId}`, cardId)}>
            <CardTile {cardId} {small} {usable} spies={hand ? [] : session.spiesOn(cardId)} />
        </div>
    </div>
{/each}
{#if cardIds.length === 0}<p class="empty">{empty}</p>{/if}

<style>
    .slot {
        flex: 0 0 var(--tile, 152px);
        width: var(--tile, 152px);
    }
    .slot.small {
        flex-basis: var(--tile, 100px);
        width: var(--tile, 100px);
    }
    .empty {
        align-self: center;
        margin: 0;
        padding: 6px 4px;
        font-size: 13.5px;
        font-style: italic;
        color: var(--pp-dim);
    }
</style>

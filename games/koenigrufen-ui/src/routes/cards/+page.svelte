<script lang="ts">
    import { Deck } from '@tabletop/koenigrufen'
    import Card from '$lib/components/Card.svelte'
    import { CardDeck } from '$lib/utils/cardStyle.js'
    import '../../app.css'

    // Every card in every card style, for checking the art.
    const styles = [
        { name: 'Tarot Nouveau', deck: CardDeck.TarotNouveau },
        { name: 'Industrie und Glück', deck: CardDeck.IndustrieUndGlueck },
        { name: 'Minimal', deck: CardDeck.Minimal }
    ].flatMap(({ name, deck }) => [
        { name, style: { uniformPips: false, deck } },
        { name: `${name}, red 10–7`, style: { uniformPips: true, deck } }
    ])
</script>

<svelte:head><title>Königrufen cards</title></svelte:head>

<main>
    {#each styles as { name, style } (name)}
        <h2>{name}</h2>
        <div class="deck">
            {#each Deck as card (card.id)}
                <Card cardId={card.id} {style} />
            {/each}
        </div>
    {/each}
</main>

<style>
    main {
        --card-w: 99px;
        padding: 16px;
        background: #1f4d31;
        color: #f1e7cf;
        min-height: 100vh;
    }

    h2 {
        margin: 12px 0 6px;
        font-weight: 700;
    }

    .deck {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
    }
</style>

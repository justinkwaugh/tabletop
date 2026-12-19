<script lang="ts">
    import { deckOf } from '@tabletop/doppelkopf'
    import Card from '$lib/components/Card.svelte'
    import '../../app.css'

    // One of every card, for checking the art.
    const cards = deckOf(false).filter((card) => card.id.endsWith('-1'))
</script>

<svelte:head><title>Doppelkopf cards</title></svelte:head>

<main>
    {#each cards as card (card.id)}
        <Card cardId={card.id} />
    {/each}
</main>

<style>
    main {
        --card-w: 140px;
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        padding: 16px;
        background: #1f4d31;
        min-height: 100vh;
    }
</style>

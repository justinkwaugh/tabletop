<script lang="ts">
    import { type Phrase, PhraseLine } from '@tabletop/card-territory-ui'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import CardBadge from './CardBadge.svelte'

    // A step of a turn, the cards and pyramids it names drawn among its words.
    let { step }: { step: Phrase } = $props()

    const session = getGameSession()
</script>

<PhraseLine {step} height={25} drop={4}
    >{#snippet card({ cardId, words })}<span class="card"
            ><CardBadge {cardId} dark={session.darkFaces} label={words} /></span
        >{/snippet}</PhraseLine
>

<style>
    /* Drawn over the line's own height, so a line with pictures stands as tall as one of words. */
    .card {
        display: inline-block;
        vertical-align: -5px;
        width: 20px;
        height: 20px;
        margin-block: -2px;
    }
</style>

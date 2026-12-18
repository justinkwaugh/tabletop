<script lang="ts">
    import { card, type Rank, type Suit } from '@tabletop/coiffeur-jass'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import type { ActionLine } from '$lib/utils/actionDescription.js'
    import SuitIcon from './SuitIcon.svelte'

    // A line of history text, with each card it names drawn as a small card: its index and suit sign.
    let { line }: { line: ActionLine } = $props()

    const gameSession = getGameSession()
    const names = $derived(gameSession.cardNames)
    // The text between the cards it names, and each card, in order.
    const parts = $derived.by(() => {
        const found: ({ text: string } | { cardId: string; name: string; suit: Suit; rank: Rank })[] =
            []
        let from = 0
        for (const cardId of line.cardIds ?? []) {
            const short = names.short(cardId)
            const at = line.text.indexOf(short, from)
            if (at < 0) {
                return [{ text: line.text }]
            }
            found.push({ text: line.text.slice(from, at) })
            found.push({ cardId, name: names.card(cardId), ...card(cardId) })
            from = at + short.length
        }
        found.push({ text: line.text.slice(from) })
        return found
    })
</script>

{#each parts as part, index (index)}{#if 'text' in part}{part.text}{:else}<span
            class="card"
            role="img"
            title={part.name}
            aria-label={part.name}
            >{names.index(part.rank)}<span class="sign"
                ><SuitIcon suit={part.suit} style={gameSession.cardStyle} /></span
            ></span
        >{/if}{/each}

<style>
    .card {
        display: inline-flex;
        align-items: center;
        gap: 1px;
        padding: 0 3px 0 4px;
        border-radius: 3px;
        background: #f7f3ec;
        color: #1f1d1a;
        font-weight: 700;
        line-height: 1.25;
        vertical-align: baseline;
    }

    .sign {
        display: inline-flex;
        width: 1.05em;
        height: 1.05em;
    }

</style>

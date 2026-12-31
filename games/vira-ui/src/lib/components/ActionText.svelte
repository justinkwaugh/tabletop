<script lang="ts">
    import { card, isRed } from '@tabletop/vira'
    import type { ActionLine } from '$lib/utils/actionDescription.js'
    import { cardName, shortCard } from '$lib/utils/cardFaces.js'
    import SuitIcon from './SuitIcon.svelte'

    // A line of history text, with each card it names drawn as a small card: its index and suit sign.
    let { line }: { line: ActionLine } = $props()

    type Part = { text: string } | { cardId: string; name: string; rank: string; red: boolean }

    // The text between the cards it names, and each card, in order.
    const parts = $derived.by(() => {
        const found: Part[] = []
        let from = 0
        for (const cardId of line.cardIds ?? []) {
            const short = shortCard(cardId)
            const at = line.text.indexOf(short, from)
            if (at < 0) {
                return [{ text: line.text }]
            }
            const { rank, suit } = card(cardId)
            found.push({ text: line.text.slice(from, at) })
            found.push({ cardId, name: cardName(cardId), rank, red: isRed(suit) })
            from = at + short.length
        }
        found.push({ text: line.text.slice(from) })
        return found
    })
</script>

{#each parts as part, index (index)}{#if 'text' in part}{part.text}{:else}<span
            class="card"
            class:red={part.red}
            role="img"
            title={part.name}
            aria-label={part.name}
            >{part.rank}<span class="sign"><SuitIcon suit={card(part.cardId).suit} /></span></span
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

    .card.red {
        color: #b3261e;
    }

    .sign {
        display: inline-flex;
        width: 1.05em;
        height: 1.05em;
    }
</style>

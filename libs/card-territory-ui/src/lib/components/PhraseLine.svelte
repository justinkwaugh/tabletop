<script lang="ts">
    import type { Snippet } from 'svelte'
    import { asPyramidColor } from '../board/placement.js'
    import { getTableSession } from '../model/tableContext.svelte.js'
    import { type CardMention, partsOf, type Phrase, type PieceMention } from '../words/phrase.js'
    import PyramidGlyph from './PyramidGlyph.svelte'

    // A step of a turn, the pyramids it names drawn among its words, and the cards it names too where
    // the title draws them (`card`).
    let {
        step,
        card,
        height = 21,
        drop = 2
    }: {
        step: Phrase
        card?: Snippet<[CardMention]>
        // The height every pyramid takes, a large one's, and how far it stands below the text's
        // baseline, in pixels.
        height?: number
        drop?: number
    } = $props()

    // The height a pyramid takes up in its line, less than the line's own, so a line with pictures
    // stands as tall as one of words.
    const ROOM = 14

    const session = getTableSession()
    const colorOf = (pieceId: number) =>
        asPyramidColor(session.gameState.faction(session.pieceFactionOf(pieceId)).color)
</script>

{#snippet pyramid(piece: PieceMention)}{#if piece.whose !== undefined}{`${piece.whose} `}{/if}<span
        class="pyramid"
        role="img"
        aria-label={piece.words}
        style:margin-bottom="{1 - drop}px"
        style:margin-top="{ROOM - height - 1 + drop}px"
        style:vertical-align="{-drop}px"
        ><PyramidGlyph
            color={colorOf(piece.pieceId)}
            size={session.pieceSizeOf(piece.pieceId)}
            {height}
        /></span
    >{/snippet}

{#each partsOf(step) as part, index (index)}{#if typeof part === 'string'}{part}{:else if 'pieceId' in part}{@render pyramid(
            part
        )}{:else if card}{@render card(part)}{:else}{part.words}{/if}{/each}

<style>
    .pyramid {
        display: inline-block;
    }
</style>

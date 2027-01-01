<script lang="ts">
    import type { Snippet } from 'svelte'
    import { CalledGameEnding } from '@tabletop/frontend-components'
    import { PyramidSize } from '@tabletop/card-territory'
    import { getTableSession } from '../model/tableContext.svelte.js'
    import { asPyramidColor } from '../board/placement.js'
    import PyramidGlyph from './PyramidGlyph.svelte'
    import EndName from './EndName.svelte'

    // The game's end in the action panel: who won, each by their colours, and below, how, in the
    // title's own terms (`detail`); a game no one won (a draw) by the title's `headline` in place
    // of the winners; or, for a game called or conceded, the host's account of it.
    let { headline, detail }: { headline?: string; detail?: Snippet } = $props()

    const session = getTableSession()
    const game = $derived(session.gameState)
    const me = $derived(session.myPlayer?.id)
    // The winners, the viewer first, so "You" leads the list.
    const winners = $derived(
        game.winningPlayerIds.toSorted((a, b) => Number(b === me) - Number(a === me))
    )

    function coloursOf(playerId: string) {
        return game.factions.filter((faction) => faction.playerId === playerId)
    }

    // Between the names of a list: "A and B", or "A, B, and C".
    function separator(position: number, count: number): string {
        if (position >= count - 1) return ''
        if (count === 2) return ' and '
        return position === count - 2 ? ', and ' : ', '
    }
</script>

<div class="end">
    {#if session.gameCall}
        <CalledGameEnding />
    {:else if headline}
        <p class="headline">{headline}</p>
        {#if detail}<p class="detail">{@render detail()}</p>{/if}
    {:else if winners.length > 0}
        <p class="headline">
            {#each winners as playerId, position (playerId)}<span class="winner"
                    >{#each coloursOf(playerId) as faction (faction.id)}<span class="glyph"
                            ><PyramidGlyph
                                color={asPyramidColor(faction.color)}
                                size={PyramidSize.Medium}
                            /></span
                        >{/each}<EndName {playerId} capitalized={position === 0} /></span
                >{separator(position, winners.length)}{/each}
            won
        </p>
        {#if detail}<p class="detail">{@render detail()}</p>{/if}
    {:else}
        <p class="headline">The game is over</p>
    {/if}
</div>

<style>
    .end {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 2px;
        text-align: center;
    }

    .headline {
        font-size: 19px;
        color: var(--ct-gold);
    }

    .winner {
        white-space: nowrap;
    }

    .glyph {
        display: inline-block;
        margin-right: 3px;
        vertical-align: -5px;
    }

    .detail {
        font-size: 15px;
        opacity: 0.85;
    }

    @media (max-width: 639px),
        (max-height: 520px) and (orientation: landscape) and (pointer: coarse) {
        .headline {
            font-size: 16px;
        }

        .detail {
            font-size: 13px;
        }
    }
</style>

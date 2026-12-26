<script lang="ts">
    import { Color } from '@tabletop/common'
    import { AMAZONS_PER_SIDE } from '@tabletop/amazons'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import AmazonIcon from './AmazonIcon.svelte'

    // A phone's small player cards, above the game: each opens the players' column.
    let { onopen }: { onopen: () => void } = $props()

    const session = getGameSession()

    const territory = $derived(session.gameState.board.territory())
    const ended = $derived(session.gameState.result !== undefined)

    const cards = $derived(
        session.gameState.players.map(({ playerId }) => {
            const color = session.colorOf(playerId)
            return {
                playerId,
                color,
                name: session.getPlayerName(playerId),
                crowned: ended
                    ? session.gameState.winningPlayerIds.includes(playerId)
                    : session.gameState.activePlayerIds.includes(playerId),
                own: territory[color],
                free: session.gameState.board.movableAmazons(color).length
            }
        })
    )
</script>

<div class="strip">
    {#each cards as card (card.playerId)}
        <button
            type="button"
            class="card"
            class:jet={card.color !== Color.White}
            class:crowned={card.crowned}
            aria-label={`${card.name}: ${card.own} squares sealed off, ${card.free} of ${AMAZONS_PER_SIDE} amazons free to move. Show the players`}
            onclick={onopen}
        >
            <span class="inner">
                <span class="figure"><AmazonIcon color={card.color} /></span>
                <span class="count">{card.own}</span><span class="caption">sealed</span>
                <span class="free">
                    <span class="count quiet">{card.free}</span><span class="caption">free</span>
                </span>
            </span>
        </button>
    {/each}
</div>

<style>
    .strip {
        display: flex;
        gap: 10px;
        padding: 6px 8px 4px;
    }

    /* The full cards' tablet of the player's own stone, cut down to one row. */
    .card {
        container-type: inline-size;
        display: flex;
        flex: 1;
        min-width: 0;
        height: 40px;
        border-radius: 6px;
        background: var(--amazons-marble);
        color: var(--amazons-marble-ink);
        box-shadow:
            inset 0 0 0 1px rgb(60 50 30 / 0.3),
            inset 0 -2px 0 rgb(60 50 30 / 0.12),
            0 2px 0 #7d7462,
            0 3px 8px rgb(5 10 0 / 0.4);
        text-align: start;
        overflow: hidden;
    }

    .inner {
        display: flex;
        flex: 1;
        align-items: center;
        gap: 5px;
        min-width: 0;
        padding: 0 10px 0 6px;
    }

    .card.jet {
        background: var(--amazons-jet);
        color: var(--amazons-jet-ink);
        box-shadow:
            inset 0 0 0 1px rgb(255 240 200 / 0.12),
            inset 0 -2px 0 rgb(0 0 0 / 0.3),
            0 2px 0 #0b0b0d,
            0 3px 8px rgb(5 10 0 / 0.45);
    }

    /* As the full cards: the one to move, and the winner, edged in gold. */
    .card.crowned {
        box-shadow:
            inset 0 0 0 1.5px var(--amazons-gold),
            inset 0 -2px 0 rgb(60 50 30 / 0.12),
            0 2px 0 var(--amazons-gold-shade),
            0 3px 10px rgb(240 200 100 / 0.25);
    }

    .figure {
        flex-shrink: 0;
        width: 19px;
        height: 33px;
        margin-inline-end: 3px;
    }

    .free {
        display: inline-flex;
        align-items: baseline;
        gap: 5px;
        margin-inline-start: auto;
    }

    /* The inscription's 0 reads as an O: counts are set in a book face's lining figures, in a
       fixed slot for two figures so the captions stand still. */
    .count {
        min-width: 2ch;
        font-family: Georgia, 'Times New Roman', serif;
        font-variant-numeric: lining-nums tabular-nums;
        font-size: 19px;
        line-height: 1;
        text-align: right;
    }

    .count.quiet {
        min-width: 1ch;
        font-size: 15px;
    }

    .caption {
        font-family: var(--amazons-inscription);
        font-size: 10px;
        letter-spacing: 0.1em;
        text-transform: uppercase;
        opacity: 0.7;
    }

    /* The narrowest phones close the card up. */
    @container (width < 170px) {
        .inner {
            gap: 3px;
            padding: 0 6px 0 4px;
        }

        .free {
            gap: 3px;
        }

        .caption {
            font-size: 9px;
            letter-spacing: 0.04em;
        }
    }
</style>

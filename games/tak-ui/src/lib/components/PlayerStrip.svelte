<script lang="ts">
    import { Color } from '@tabletop/common'
    import { PieceKind, pieceIdsOf } from '@tabletop/tak'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { lookOf } from '$lib/board/looks.js'
    import PieceIcon from './PieceIcon.svelte'
    import CapstoneSlot from './CapstoneSlot.svelte'

    // A phone's small player cards, above the game: each opens the players' column.
    let { onopen }: { onopen: () => void } = $props()

    const session = getGameSession()

    const size = $derived(session.gameState.board.size)
    const options = $derived({ flat: false, square: session.squarePieces, turns: 0 })

    const cards = $derived(
        session.gameState.players.map(({ playerId }) => {
            const color = session.color(playerId)
            const reserve = session.gameState.board.reserve(color)
            const flats = session.gameState.board.flatCount(color)
            return {
                playerId,
                name: session.getPlayerName(playerId),
                active: session.gameState.activePlayerIds.includes(playerId),
                stones: reserve.stones,
                stoneLook: lookOf(
                    size,
                    pieceIdsOf(size, color, PieceKind.Stone)[0],
                    'flat',
                    options
                ),
                capstones: pieceIdsOf(size, color, PieceKind.Capstone).map((id, index) => ({
                    look: lookOf(size, id, 'capstone', options),
                    gone: index >= reserve.capstones
                })),
                flats,
                komi: color === Color.Black ? session.komi : 0
            }
        })
    )
</script>

<div class="strip">
    {#each cards as card (card.playerId)}
        <button
            type="button"
            class="card tak-frame"
            aria-label={`${card.name}: ${card.stones} stones and ${card.capstones.filter((capstone) => !capstone.gone).length} capstones left, ${card.flats} flats${card.komi > 0 ? ` and ${card.komi} komi` : ''}. Show the players`}
            onclick={onopen}
        >
            <span class="inner tak-parchment">
                <span class="stones">
                    <strong>{card.stones}</strong>
                    <PieceIcon look={card.stoneLook} height={20} />
                </span>
                <span class="capstones">
                    {#each card.capstones as capstone, index (index)}
                        <CapstoneSlot look={capstone.look} gone={capstone.gone} height={24} />
                    {/each}
                </span>
                <span class="flats">
                    <strong>{card.flats}</strong>
                    <span class="captions">
                        <span class="caption">flats</span>
                        {#if card.komi > 0}<span class="caption">+{card.komi}</span>{/if}
                    </span>
                </span>
            </span>
            <span class="brass" class:shown={card.active} aria-hidden="true"></span>
        </button>
    {/each}
</div>

<style>
    .strip {
        display: flex;
        gap: 10px;
        padding: 6px 8px 4px;
    }

    .card {
        container-type: inline-size;
        position: relative;
        display: flex;
        flex: 1;
        min-width: 0;
        padding: 4px;
        border-radius: 7px;
        color: var(--tak-count-ink);
        font-family: var(--tak-serif);
        font-weight: 700;
        text-align: start;
    }

    .inner {
        display: flex;
        flex: 1;
        align-items: center;
        gap: clamp(4px, 5cqi, 10px);
        min-width: 0;
        height: 32px;
        padding: 0 clamp(4px, 5cqi, 8px);
        overflow: hidden;
    }

    /* The narrowest phones set the komi under the word. */
    @container (width < 160px) {
        .inner {
            gap: 3px;
            padding: 0 4px;
        }

        .captions {
            flex-direction: column;
            gap: 0;
            font-size: 12px;
            line-height: 1.05;
        }
    }

    .stones,
    .flats {
        display: inline-flex;
        align-items: center;
        gap: 3px;
    }

    strong {
        font-size: 18px;
        font-variant-numeric: tabular-nums;
        line-height: 1;
    }

    .stones strong {
        min-width: 2ch;
        text-align: end;
    }

    .capstones {
        display: inline-flex;
        gap: 2px;
    }

    .flats {
        margin-inline-start: auto;
    }

    .captions {
        display: flex;
        gap: 4px;
    }

    .caption {
        font-size: 13px;
        letter-spacing: 0.03em;
        color: var(--tak-count-quiet);
    }

    /* As round the full cards, a little thinner. */
    .brass {
        position: absolute;
        inset: -3px;
        border-radius: 9px;
        border: 2.5px solid;
        border-color: var(--tak-brass-lit) var(--tak-brass-dim) var(--tak-brass-dim)
            var(--tak-brass-lit);
        box-shadow:
            0 0 0 1px var(--tak-brass-shade),
            inset 0 0 0 1px var(--tak-brass-shade);
        pointer-events: none;
        opacity: 0;
        transition: opacity 0.2s;
    }

    .brass.shown {
        opacity: 1;
    }
</style>

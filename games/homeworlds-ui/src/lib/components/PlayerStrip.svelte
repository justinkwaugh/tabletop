<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { TOP_DOWN_VIEW } from '$lib/board/view.js'
    import { starsOf } from '$lib/board/layout.js'
    import type { PyramidPose } from '$lib/board/pyramid.js'
    import { drawHolder, tokenHolder, winnerHolder } from '$lib/model/turnToken.svelte.js'
    import PieceFigure from './PieceFigure.svelte'
    import TurnToken from './TurnToken.svelte'
    import EndToken from './EndToken.svelte'
    import starsNear from '$lib/images/stars-near.webp'
    import starsFar from '$lib/images/stars-far.webp'

    // A phone's small player cards, above the game: each opens the players' column.
    let { onopen }: { onopen: () => void } = $props()

    const session = getGameSession()
    const uid = $props.id()
    const TOKEN_RADIUS = 13
    const TOKEN_BOX = TOKEN_RADIUS * 2 + 4
    // Screen pixels per table unit, so a homeworld's two Large stars stand within the card.
    const UNIT = 0.26
    const starfield = `url('${starsNear}') 0 0 / 331px 331px, url('${starsFar}') 0 0 / 211px 211px`

    // The token in each card's socket, from the state shown, as the full cards' when no step plays.
    const TOKENS = [
        { kind: 'turn', holder: tokenHolder, label: 'their turn' },
        { kind: 'win', holder: winnerHolder, label: 'the winner' },
        { kind: 'draw', holder: drawHolder, label: 'a draw' }
    ] as const

    const state = $derived(session.gameState)
    const homes = $derived(state.players.map((player) => session.homeStarsOf(player.playerId)))
    const cards = $derived(
        state.players.map(({ playerId }) => {
            const home = state.starMap.homeworldOf(playerId)
            const fleet = state.starMap.systems.flatMap((system) =>
                state.starMap.ownShips(system, playerId)
            ).length
            const token = TOKENS.find(({ holder }) => holder(state).includes(playerId))
            return {
                playerId,
                name: session.getPlayerName(playerId),
                color: session.colors.getPlayerBgColorValue(playerId),
                homeStars: home
                    ? starsOf(home).map((star) => ({
                          piece: star.piece,
                          pose: {
                              kind: 'star',
                              yaw: star.yaw,
                              lift: star.lift
                          } satisfies PyramidPose
                      }))
                    : [],
                fleet,
                token
            }
        })
    )
</script>

<div class="strip">
    {#each cards as card (card.playerId)}
        <button
            type="button"
            class="card"
            style:--player={card.color}
            style:--starfield={starfield}
            aria-label={`${card.name}: ${card.fleet} ships in the fleet${card.token ? `, ${card.token.label}` : ''}. Show the players`}
            onclick={onopen}
        >
            <span class="inner">
                <span class="name">{card.name}</span>
                {#if card.homeStars.length > 0}
                    <span class="home">
                        <PieceFigure pieces={card.homeStars} unit={UNIT} label="Home stars" />
                    </span>
                {/if}
                <span class="fleet"
                    ><b class="count">{card.fleet}</b><span class="caption">fleet</span></span
                >
                <!-- As on the full card, every card has the socket, the token in the one it lies on. -->
                <span class="socket" aria-hidden="true">
                    {#if card.token}
                        <svg
                            viewBox="{-TOKEN_BOX / 2} {-TOKEN_BOX / 2} {TOKEN_BOX} {TOKEN_BOX}"
                            width={TOKEN_BOX}
                            height={TOKEN_BOX}
                        >
                            {#if card.token.kind === 'turn'}
                                <TurnToken
                                    radius={TOKEN_RADIUS}
                                    view={TOP_DOWN_VIEW}
                                    facingFar={false}
                                    uid="{uid}-{card.playerId}-turn"
                                />
                            {:else}
                                <EndToken
                                    radius={TOKEN_RADIUS}
                                    uid="{uid}-{card.playerId}-{card.token.kind}"
                                    kind={card.token.kind}
                                    {homes}
                                />
                            {/if}
                        </svg>
                    {/if}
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

    /* The full card's window onto the stars, lit in the player's colour round the socket, cut
       down to one row. */
    .card {
        container-type: inline-size;
        display: flex;
        flex: 1;
        min-width: 0;
        height: 40px;
        border: 1.5px solid var(--player);
        border-radius: 8px;
        background:
            radial-gradient(
                circle 90px at calc(100% - 19px) 50%,
                color-mix(in srgb, var(--player) 30%, transparent),
                transparent
            ),
            var(--starfield), #100e1b;
        color: var(--hw-table-ink);
        text-align: start;
        overflow: hidden;
    }

    .inner {
        display: flex;
        flex: 1;
        align-items: center;
        gap: 6px;
        min-width: 0;
        padding: 0 3px 0 8px;
    }

    /* The name in the player's colour, in the map's spaced capitals. */
    .name {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        color: color-mix(in srgb, var(--player) 55%, white);
        font-size: 13px;
        font-weight: 600;
        letter-spacing: 0.12em;
        text-overflow: ellipsis;
        text-transform: uppercase;
        white-space: nowrap;
    }

    .home {
        display: flex;
        flex-shrink: 0;
    }

    /* The count over its caption, so the name keeps the width. */
    .fleet {
        display: inline-flex;
        flex-direction: column;
        flex-shrink: 0;
        align-items: center;
    }

    .count {
        font-size: 16px;
        font-variant-numeric: tabular-nums;
        line-height: 1;
    }

    /* As the full cards' captions. */
    .caption {
        margin-inline-end: -0.14em;
        font-size: 9px;
        font-weight: 700;
        line-height: 1.2;
        letter-spacing: 0.14em;
        text-transform: uppercase;
        color: var(--hw-table-ink-quiet);
    }

    .socket {
        display: flex;
        flex-shrink: 0;
        align-items: center;
        justify-content: center;
        width: 30px;
        height: 30px;
        border-radius: 50%;
        box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--player) 45%, transparent);
    }

    /* The narrowest phones close the card up, so a short name still fits. */
    @container (width < 150px) {
        .inner {
            gap: 3px;
            padding-inline-start: 6px;
        }

        .name {
            font-size: 12px;
            letter-spacing: 0.03em;
        }

        .caption {
            margin-inline-end: -0.06em;
            letter-spacing: 0.06em;
        }
    }
</style>

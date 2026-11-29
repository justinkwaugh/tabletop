<script lang="ts">
    import { ms } from '$lib/animators/tempo.js'
    import {
        pieceColor,
        pieceSize,
        PYRAMID_COLORS,
        PyramidSize,
        type HydratedHomeworldsPlayerState
    } from '@tabletop/homeworlds'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { scale } from 'svelte/transition'
    import { FLAT_VIEW } from '$lib/board/view.js'
    import { starsOf } from '$lib/board/layout.js'
    import type { PyramidPose } from '$lib/board/pyramid.js'
    import { figureBounds } from '$lib/board/figure.js'
    import PieceFigure from './PieceFigure.svelte'
    import TurnToken from './TurnToken.svelte'

    let { playerState }: { playerState: HydratedHomeworldsPlayerState } = $props()

    const session = getGameSession()
    const playerId = $derived(playerState.playerId)
    const uid = $props.id()
    // The turn token, the size it is drawn on the card.
    const TOKEN_RADIUS = 27
    // Screen pixels per table unit for the pieces on the card.
    const UNIT = 0.36
    // A ship lying and pointing right, its tip turned a little away across the table.
    const SHIP: PyramidPose = { kind: 'ship', heading: Math.PI / 2 - 0.3 }
    // Each colour's row as tall as a Large ship, so the rows hold their places on every card.
    const ROW_HEIGHT = figureBounds([{ size: PyramidSize.Large, pose: SHIP }]).height * UNIT

    const isActive = $derived(session.gameState.activePlayerIds.includes(playerId))
    const isWinner = $derived(
        session.gameState.result !== undefined &&
            session.gameState.winningPlayerIds.length === 1 &&
            session.gameState.winningPlayerIds.includes(playerId)
    )
    const starMap = $derived(session.gameState.starMap)
    const home = $derived(starMap.homeworldOf(playerId))
    const byKind = (a: number, b: number) =>
        pieceSize(b) - pieceSize(a) ||
        PYRAMID_COLORS.indexOf(pieceColor(a)) - PYRAMID_COLORS.indexOf(pieceColor(b))
    const homeShips = $derived(
        home
            ? starMap
                  .ownShips(home, playerId)
                  .map((ship) => ship.piece)
                  .toSorted(byKind)
            : []
    )
    const homeStars = $derived(
        home
            ? starsOf(home).map((star) => ({
                  piece: star.piece,
                  pose: { kind: 'star', yaw: star.yaw, lift: star.lift } satisfies PyramidPose
              }))
            : []
    )
    const fleet = $derived(
        starMap.systems
            .flatMap((system) => starMap.ownShips(system, playerId))
            .map((ship) => ship.piece)
            .toSorted(byKind)
    )
    // The fleet in a row for each colour, largest first, each colour in its own place on every
    // card: red and yellow over green and blue, as the Bank's order runs.
    const fleetRows = $derived(
        PYRAMID_COLORS.map((color) => ({
            color,
            ships: fleet.filter((ship) => pieceColor(ship) === color)
        }))
    )
</script>

<div
    class="tray"
    class:active={isActive}
    style:--player={session.colors.getPlayerBgColorValue(playerId)}
    style:--player-text={session.colors.getPlayerTextColorValue(playerId)}
>
    <div class="band flex items-center gap-2 px-3 py-1 font-semibold">
        <span class="truncate text-[17px]">{session.getPlayerName(playerId)}</span>
        <span class="ms-auto text-[13px] tracking-[0.12em] whitespace-nowrap uppercase">
            {#if isWinner}Winner{:else if isActive}Playing{/if}
        </span>
    </div>
    <div class="body">
        <div class="home">
            <span class="caption">home</span>
            <span class="pieces">
                {#if home}
                    <PieceFigure pieces={homeStars} unit={UNIT} label="Home stars" />
                    {#each homeShips as ship (ship)}
                        <PieceFigure
                            pieces={[{ piece: ship, pose: SHIP }]}
                            unit={UNIT}
                            label="Ship"
                        />
                    {/each}
                {:else}
                    <span class="none"
                        >{session.gameState.result ? 'destroyed' : 'not yet built'}</span
                    >
                {/if}
            </span>
        </div>
        <div class="fleet">
            <span class="caption">fleet <b class="count">{fleet.length}</b></span>
            <div class="fleet-rows" style:--row-height="{ROW_HEIGHT}px">
                {#each fleetRows as row (row.color)}
                    <span class="pieces">
                        {#each row.ships as ship (ship)}
                            <PieceFigure
                                pieces={[{ piece: ship, pose: SHIP }]}
                                unit={UNIT}
                                label="Ship"
                            />
                        {/each}
                    </span>
                {/each}
            </div>
        </div>
        <!-- The turn token lies on the card of the player whose turn it is, for the look of the
             box's token: the prompt holds the turn's ending. -->
        <span class="token-spot">
            {#if isActive && session.gameState.result === undefined}
                <span
                    class="token"
                    role="img"
                    aria-label="Turn token"
                    transition:scale={{ duration: ms(220), start: 0.6 }}
                >
                    <svg
                        viewBox="{-TOKEN_RADIUS - 4} {-TOKEN_RADIUS - 4} {TOKEN_RADIUS * 2 +
                            8} {TOKEN_RADIUS * 2 + 8}"
                        width={TOKEN_RADIUS * 2 + 8}
                        height={TOKEN_RADIUS * 2 + 8}
                    >
                        <TurnToken
                            radius={TOKEN_RADIUS}
                            view={FLAT_VIEW}
                            facingFar={false}
                            uid="{uid}-token"
                        />
                    </svg>
                </span>
            {/if}
        </span>
    </div>
</div>

<style>
    /* Dark like the table, so the pyramids glow on it as they do on the board; the player's colour
       in the name band. */
    .tray {
        border-radius: 12px;
        overflow: hidden;
        background: var(--hw-card);
        box-shadow:
            inset 0 0 0 1px var(--hw-card-edge),
            var(--hw-panel-shadow);
        color: var(--hw-table-ink);
    }

    .band {
        background: var(--player);
        color: var(--player-text);
    }

    .tray.active {
        box-shadow:
            inset 0 0 0 2px var(--hw-target),
            var(--hw-panel-shadow);
    }

    /* Each count's caption over its pieces, so the fleet has the card's width; the token beside
       the home row. */
    .body {
        display: grid;
        grid-template-columns: 1fr max-content;
        gap: 4px 10px;
        padding: 4px 12px 10px;
    }

    .home,
    .fleet {
        display: flex;
        flex-direction: column;
        gap: 2px;
    }

    .fleet {
        grid-column: 1 / span 2;
    }

    /* Two columns of one width, so each colour keeps its place from card to card; room in each
       for four Large ships, more than a colour's ships usually number. */
    .fleet-rows {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 160px));
        gap: 2px 14px;
    }

    .fleet-rows .pieces {
        min-height: var(--row-height);
    }

    .pieces {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-end;
        gap: 4px 4px;
        min-height: 30px;
    }

    .token-spot {
        grid-column: 2;
        grid-row: 1;
        align-self: center;
        width: 62px;
        height: 62px;
        margin: -4px -6px -4px 0;
    }

    .token {
        display: block;
    }

    .count {
        margin-left: 4px;
        font-size: 15px;
        color: var(--hw-table-ink);
    }

    .caption,
    .none {
        font-size: 13px;
        letter-spacing: 0.04em;
        color: var(--hw-table-ink-quiet);
    }
</style>

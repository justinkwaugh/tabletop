<script lang="ts">
    import { LIGHT, type HydratedPontePlayerState } from '@tabletop/ponte-del-diavolo'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { LOOK_URLS } from '$lib/board/lookUrls.js'
    import type { CardAnimator } from '$lib/animators/cardAnimator.svelte.js'
    import type { ScoreTicker } from '$lib/animators/scoreTicker.svelte.js'
    import IslandIcon from './IslandIcon.svelte'

    let {
        playerState,
        cards,
        ticker
    }: { playerState: HydratedPontePlayerState; cards: CardAnimator; ticker: ScoreTicker } =
        $props()

    const session = getGameSession()

    const isWinner = $derived(
        session.gameState.result !== undefined &&
            session.gameState.winningPlayerIds.includes(playerState.playerId)
    )
    // The card as it is, and while a swap trades the colours, as it was laid over it.
    const trade = $derived(cards.trading.get(playerState.playerId))
    const layers = $derived([
        {
            color: cards.colorOf(playerState.playerId),
            active: cards.activeOf(playerState.playerId)
        },
        ...(trade === undefined ? [] : [{ color: trade.from, active: trade.wasActive }])
    ])
    // White's pass leaves red one last turn; the cards say so until the game ends.
    const lightPassed = $derived(cards.passed())
    const labelOf = (shown: { color: string; active: boolean }) => {
        if (isWinner) return 'Winner'
        if (lightPassed && shown.color === LIGHT) return 'Passed'
        if (shown.active) return lightPassed ? 'Last turn' : 'Playing'
        return ''
    }
    const standing = $derived(session.gameState.standing(playerState.playerId))

    // A bridge drawn as a straight arch.
    const BRIDGE_LOOK = LOOK_URLS['bridge-p2p0-tilt0']
    const COPING = LOOK_URLS['board-coping-8']
    const WATER = LOOK_URLS['board-water-12']
    const BRICK = LOOK_URLS['band-brick']
    const STONE = LOOK_URLS['band-stone']
</script>

<!-- A card laid out as a stretch of the lagoon framed in the board's coping: the name band paved
     in the side's own tiles, the counts on the water below. -->
<div
    class="tray"
    style:--coping="url({COPING})"
    style:--water="url({WATER})"
    style:--brick="url({BRICK})"
    style:--stone="url({STONE})"
>
    <div class="stack">
        {#each layers as shown, index (index)}
            <div
                class="band ponte-side {shown.color} flex items-center gap-2 px-3 py-1 font-semibold"
                aria-hidden={index > 0}
                {@attach cards.part(playerState.playerId, index > 0 ? 'old-band' : 'band')}
            >
                <span class="truncate text-[17px]"
                    >{session.getPlayerName(playerState.playerId)}</span
                >
                <span class="ms-auto text-[13px] tracking-[0.12em] whitespace-nowrap uppercase">
                    {#key labelOf(shown)}<span
                            {@attach index === 0
                                ? cards.part(playerState.playerId, 'label')
                                : undefined}>{labelOf(shown)}</span
                        >{/key}
                </span>
            </div>
        {/each}
        <!-- The playing side's water line along the foot of its name band. -->
        {#each layers as shown, index (index)}
            {#if shown.active}
                <span
                    class="playing"
                    {@attach cards.part(playerState.playerId, index > 0 ? 'old-ring' : 'ring')}
                ></span>
            {/if}
        {/each}
    </div>
    <div class="body">
        <span class="points" {@attach ticker.count(playerState.playerId, 'points')}
            >{standing.points}</span
        >
        <span class="caption">points</span>
        <span class="tally ms-auto" title="islands">
            <span class="stack">
                {#each layers as shown, index (index)}
                    <span
                        class="flex"
                        {@attach cards.part(
                            playerState.playerId,
                            index > 0 ? 'old-island' : 'island'
                        )}><IslandIcon color={shown.color} /></span
                    >
                {/each}
            </span>
            <span class="count" {@attach ticker.count(playerState.playerId, 'islands')}
                >{standing.islands}</span
            >
            <span class="sr-only">islands</span>
        </span>
        <span class="tally" title="bridges">
            <img class="arch" src={BRIDGE_LOOK} alt="" aria-hidden="true" />
            <span class="count" {@attach ticker.count(playerState.playerId, 'bridges')}
                >{standing.bridges}</span
            >
            <span class="sr-only">bridges</span>
        </span>
    </div>
</div>

<style>
    /* The coping's corner blocks are 54 of its pixels across, drawn 7 wide. */
    .tray {
        border: 7px solid transparent;
        border-image: var(--coping) 54 round;
        background: var(--water) 0 0 / 640px;
        box-shadow: var(--ponte-panel-shadow);
        overflow: hidden;
        position: relative;
    }

    /* A part as it is, with the colour it had laid over it while a swap trades them. */
    .stack {
        display: grid;
        position: relative;
    }

    .stack > :global(*) {
        grid-area: 1 / 1;
    }

    .band.red,
    .band.white {
        box-shadow: inset 0 -1px 0 rgb(0 0 0 / 0.25);
    }

    /* Brick runs on from square to square; the stone strip is a card wide. */
    .band.red {
        background: var(--brick) 0 0 / 64px;
        /* Traced in dark brick, as the counts on the water are in dark water. */
        text-shadow:
            1px 0 0 #2e0b07,
            -1px 0 0 #2e0b07,
            0 1px 0 #2e0b07,
            0 -1px 0 #2e0b07,
            1px 1px 0 #2e0b07,
            -1px -1px 0 #2e0b07,
            1px -1px 0 #2e0b07,
            -1px 1px 0 #2e0b07,
            0 2px 3px rgb(40 10 6 / 0.6);
    }

    .band.white {
        background: var(--stone) center / 320px auto repeat-x;
        text-shadow: 0 1px 0 rgb(255 255 255 / 0.6);
    }

    .playing {
        align-self: end;
        height: 3px;
        background: var(--ponte-playing);
        box-shadow: 0 2px 6px rgb(94 240 255 / 0.8);
        pointer-events: none;
    }

    .body {
        display: flex;
        align-items: center;
        gap: 4px;
        padding: 6px 12px;
        color: var(--ponte-on-water);
        font-weight: 600;
        text-shadow: var(--ponte-on-water-shadow);
    }

    .points {
        font-size: 24px;
        font-weight: 800;
        font-variant-numeric: tabular-nums;
        line-height: 1;
        transform-origin: center;
    }

    .caption {
        font-size: 13px;
        letter-spacing: 0.04em;
    }

    /* A tally: the piece, then its count; the two tallies held well apart. */
    .tally {
        display: flex;
        align-items: center;
        gap: 6px;
    }

    .tally + .tally {
        margin-left: 22px;
    }

    .count {
        min-width: 1.4ch;
        font-size: 18px;
        font-weight: 800;
        font-variant-numeric: tabular-nums;
    }

    .arch {
        width: 44px;
        flex: none;
    }
</style>

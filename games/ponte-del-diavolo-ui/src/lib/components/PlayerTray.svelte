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
        if (shown.active && lightPassed) return 'Last turn'
        return ''
    }

    // A bridge drawn as a straight arch.
    const BRIDGE_LOOK = LOOK_URLS['bridge-p2p0-tilt0']
    const COPING = LOOK_URLS['board-coping-8']
    const WATER = LOOK_URLS['board-water-12']
    const BRICK = LOOK_URLS['band-brick']
    const STONE = LOOK_URLS['band-stone']
    const FACE = LOOK_URLS['board-near-8']
</script>

<!-- A card laid out as a stretch of the lagoon framed in the board's coping: the name band paved
     in the side's own tiles, the counts on the water below. The playing side's card has its walls
     raised: they shade the band and the water inside them, and stand the card off the table. -->
<div class="card">
    {#each layers as shown, index (index)}
        {#if shown.active}
            <span
                class="lift"
                {@attach cards.part(playerState.playerId, index > 0 ? 'old-lift' : 'lift')}
            ></span>
        {/if}
    {/each}
    <div
        class="tray"
        style:--coping="url({COPING})"
        style:--water="url({WATER})"
        style:--brick="url({BRICK})"
        style:--stone="url({STONE})"
        style:--face="url({FACE})"
    >
        <div class="stack">
            {#each layers as shown, index (index)}
                <div
                    class="band ponte-side {shown.color} flex items-center gap-2 px-3 py-1 font-semibold"
                    aria-hidden={index > 0}
                    {@attach cards.part(playerState.playerId, index > 0 ? 'old-band' : 'band')}
                >
                    <span class="who truncate text-[22px]"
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
            <span class="points" {@attach ticker.count(playerState.playerId, 'points')}></span>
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
                <span class="count" {@attach ticker.count(playerState.playerId, 'islands')}></span>
                <span class="sr-only">islands</span>
            </span>
            <span class="tally" title="bridges">
                <img class="arch" src={BRIDGE_LOOK} alt="" aria-hidden="true" />
                <span class="count" {@attach ticker.count(playerState.playerId, 'bridges')}></span>
                <span class="sr-only">bridges</span>
            </span>
        </div>
        {#each layers as shown, index (index)}
            {#if shown.active}
                <span
                    class="walls"
                    {@attach cards.part(playerState.playerId, index > 0 ? 'old-walls' : 'walls')}
                    ><span class="face far"></span><span class="face side left"><span></span></span
                    ><span class="face side right"><span></span></span></span
                >
            {/if}
        {/each}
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

    /* Room inside the clipped name for its trace. */
    .who {
        padding: 3px 4px;
        margin: -3px -4px;
    }

    .card {
        position: relative;
    }

    /* The raised walls' shadow on the table, behind the card. */
    .lift {
        position: absolute;
        inset: 0;
        box-shadow: 0 3px 6px rgb(40 30 20 / 0.22);
        pointer-events: none;
    }

    /* The raised walls inside the card: the far wall's face and the side walls' faces in the
       board's own dry ashlar, a fine seam at their foot, then their soft shadow on the band and
       the water. */
    .walls {
        position: absolute;
        inset: 0;
        box-shadow:
            inset 0 9px 0 rgb(30 26 20 / 0.35),
            inset 5px 0 0 rgb(30 26 20 / 0.25),
            inset -5px 0 0 rgb(30 26 20 / 0.25),
            inset 0 12px 5px rgb(10 20 25 / 0.2),
            inset 7px 0 4px rgb(10 20 25 / 0.12),
            inset -7px 0 4px rgb(10 20 25 / 0.12),
            inset 0 -1px 2px rgb(10 20 25 / 0.15);
        pointer-events: none;
    }

    /* The board's near face, 64 of its pixels high, drawn 13 high: two courses show on the far
       face, one on each side face. */
    .face {
        position: absolute;
        overflow: hidden;
    }

    .far {
        top: 0;
        left: 0;
        right: 0;
        height: 8px;
        background:
            linear-gradient(rgb(20 16 10 / 0.08), rgb(20 16 10 / 0.08)),
            var(--face) 0 0 / auto 13px repeat-x;
    }

    /* A side wall's face is the same stone turned on end, foreshortened. */
    .side {
        top: 0;
        bottom: 0;
        width: 4px;
    }

    .side > span {
        position: absolute;
        top: 0;
        width: 400px;
        height: 4px;
        background: var(--face) 0 0 / auto 13px repeat-x;
        transform-origin: 0 0;
    }

    /* Each turned so its top meets the coping and its foot the water; the left face, turned
       from the sky, a shade darker. */
    .left {
        left: 0;
    }

    .left > span {
        left: 0;
        background:
            linear-gradient(rgb(20 16 10 / 0.2), rgb(20 16 10 / 0.2)),
            var(--face) 0 0 / auto 13px repeat-x;
        transform: rotate(-90deg) translateX(-400px);
    }

    .right {
        right: 0;
    }

    .right > span {
        left: 4px;
        transform: rotate(90deg);
    }

    .playing {
        align-self: end;
        height: 5px;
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

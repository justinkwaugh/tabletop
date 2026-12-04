<script lang="ts">
    import { LIGHT, type HydratedPontePlayerState } from '@tabletop/ponte-del-diavolo'
    import { fade } from 'svelte/transition'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { LOOK_URLS } from '$lib/board/lookUrls.js'
    import type { SwapAnimator } from '$lib/animators/swapAnimator.svelte.js'
    import type { ScoreTicker } from '$lib/animators/scoreTicker.svelte.js'
    import IslandIcon from './IslandIcon.svelte'

    let {
        playerState,
        swap,
        ticker
    }: { playerState: HydratedPontePlayerState; swap: SwapAnimator; ticker: ScoreTicker } = $props()

    const session = getGameSession()

    const isWinner = $derived(
        session.gameState.result !== undefined &&
            session.gameState.winningPlayerIds.includes(playerState.playerId)
    )
    // The card as it is, and while a swap trades the colours, as it was laid over it.
    const trade = $derived(swap.trading.get(playerState.playerId))
    const layers = $derived([
        { color: swap.colorOf(playerState.playerId), active: swap.activeOf(playerState.playerId) },
        ...(trade === undefined ? [] : [{ color: trade.from, active: trade.wasActive }])
    ])
    // White's pass leaves red one last turn; the cards say so until the game ends.
    const lightPassed = $derived(
        session.gameState.lightPassed && session.gameState.result === undefined
    )
    const labelOf = (shown: { color: string; active: boolean }) => {
        if (isWinner) return 'Winner'
        if (lightPassed && shown.color === LIGHT) return 'Passed'
        if (shown.active) return lightPassed ? 'Last turn' : 'Playing'
        return ''
    }
    // The pass's labels fade in as it lands; Playing and Winner change as they always have.
    const fadeOf = (label: string) => (label === 'Passed' || label === 'Last turn' ? 180 : 0)
    const standing = $derived(session.gameState.standing(playerState.playerId))

    // A bridge drawn as a straight arch.
    const BRIDGE_LOOK = LOOK_URLS['bridge-p2p0-tilt0']
</script>

<div class="tray">
    <!-- The playing side's ring, under the name band as the panel's edge is. -->
    {#each layers as shown, index (index)}
        {#if shown.active}
            <span
                class="ring"
                {@attach swap.part(playerState.playerId, index > 0 ? 'old-ring' : 'ring')}
            ></span>
        {/if}
    {/each}
    <div class="stack">
        {#each layers as shown, index (index)}
            <div
                class="ponte-side {shown.color} flex items-center gap-2 rounded-t-[10px] px-3 py-1 font-semibold"
                aria-hidden={index > 0}
                {@attach swap.part(playerState.playerId, index > 0 ? 'old-band' : 'band')}
            >
                <span class="truncate text-[17px]"
                    >{session.getPlayerName(playerState.playerId)}</span
                >
                <span class="ms-auto text-[13px] tracking-[0.12em] whitespace-nowrap uppercase">
                    {#key labelOf(shown)}<span in:fade={{ duration: fadeOf(labelOf(shown)) }}
                            >{labelOf(shown)}</span
                        >{/key}
                </span>
            </div>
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
                        {@attach swap.part(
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
    .tray {
        border-radius: 12px;
        background: var(--ponte-panel);
        box-shadow:
            inset 0 0 0 1px var(--ponte-panel-edge),
            var(--ponte-panel-shadow);
        color: var(--ponte-ink);
        overflow: hidden;
        position: relative;
    }

    .ring {
        position: absolute;
        inset: 0;
        border-radius: inherit;
        box-shadow: inset 0 0 0 2px var(--ponte-target);
        pointer-events: none;
    }

    /* A part as it is, with the colour it had laid over it while a swap trades them. */
    .stack {
        display: grid;
        position: relative;
    }

    .stack > :global(*) {
        grid-area: 1 / 1;
    }

    .body {
        display: flex;
        align-items: center;
        gap: 4px;
        padding: 6px 12px;
    }

    .points {
        font-size: 24px;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        line-height: 1;
        transform-origin: center;
    }

    .caption {
        font-size: 13px;
        letter-spacing: 0.04em;
        color: var(--ponte-ink-quiet);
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
        font-weight: 700;
        font-variant-numeric: tabular-nums;
    }

    .arch {
        width: 30px;
        flex: none;
    }
</style>

<script lang="ts">
    import { Color } from '@tabletop/common'
    import type { HydratedYPlayerState } from '@tabletop/game-of-y'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { stoneBox, stoneLook } from '$lib/board/looks.js'
    import { TILT } from '$lib/board/geometry.js'
    import { LOOK_URLS } from '$lib/board/lookUrls.js'
    import SideMark from './SideMark.svelte'
    import { sidesReached } from './sidesReached.js'

    let { playerState }: { playerState: HydratedYPlayerState } = $props()

    const session = getGameSession()

    const isActive = $derived(session.gameState.activePlayerIds.includes(playerState.playerId))
    const isWinner = $derived(
        session.gameState.result !== undefined &&
            session.gameState.winningPlayerIds.includes(playerState.playerId)
    )
    const color = $derived(session.colorOf(playerState.playerId))
    const sides = $derived(sidesReached(session.gameState.board, color))
    const spoken = $derived(
        `${color === Color.Black ? 'Black' : 'White'}${isWinner ? ', winner' : isActive ? ', playing' : ''}, reaching ${sides.length} of 3 sides`
    )
    // The tray shows its stone from the side, whichever way the board is seen.
    const look = stoneBox(TILT)
</script>

<!-- A plaque of the board's own wood, raised for the player to move and for the winner. -->
<div class="plaque" class:raised={isActive || isWinner}>
    <svg class="stone" viewBox="{look.x} {look.y} {look.width} {look.height}" aria-hidden="true">
        <image
            href={LOOK_URLS[stoneLook(color, false)]}
            x={look.x}
            y={look.y}
            width={look.width}
            height={look.height}
        ></image>
    </svg>
    <span class="name truncate">{session.getPlayerName(playerState.playerId)}</span>
    <span class="sr-only">{spoken}</span>
    <span class="ms-auto"><SideMark {color} {sides} /></span>
</div>

<style>
    .plaque {
        --slab: 1px;
        display: flex;
        align-items: center;
        gap: 10px;
        height: 52px;
        margin-bottom: 5px;
        padding: 0 8px 0 12px;
        border-radius: 8px;
        background: var(--y-wood) center / 640px auto;
        color: var(--y-ink);
        box-shadow:
            inset 0 0 0 1px rgb(110 70 25 / 0.35),
            inset 0 1px 0 rgb(255 240 210 / 0.5),
            0 var(--slab) 0 #b7843f,
            0 calc(var(--slab) + 1px) 8px rgb(60 40 20 / 0.28);
        transition:
            transform 0.2s,
            box-shadow 0.2s;
    }

    /* Sitting on the card, like the side mark: a dark line where it touches, a soft shadow below. */
    .stone {
        flex-shrink: 0;
        filter: drop-shadow(0 1px 0.6px rgb(50 30 10 / 0.5))
            drop-shadow(0 4px 4px rgb(60 40 20 / 0.3));
        width: 32px;
        height: 28px;
    }

    .name {
        min-width: 0;
        font-size: 17px;
        font-weight: 600;
    }

    .raised {
        --slab: 5px;
        transform: translateY(-3px);
        box-shadow:
            inset 0 0 0 1px rgb(110 70 25 / 0.35),
            inset 0 1px 0 rgb(255 240 210 / 0.5),
            0 var(--slab) 0 #b7843f,
            0 8px 14px rgb(60 40 20 / 0.32);
    }
</style>

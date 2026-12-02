<script lang="ts">
    import { Color } from '@tabletop/common'
    import {
        PieceKind,
        pieceIdsOf,
        type BoardSize,
        type HydratedTakPlayerState
    } from '@tabletop/tak'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { lookOf } from '$lib/board/looks.js'
    import PieceIcon from './PieceIcon.svelte'

    let { playerState }: { playerState: HydratedTakPlayerState } = $props()

    const session = getGameSession()

    const isActive = $derived(session.gameState.activePlayerIds.includes(playerState.playerId))
    const isWinner = $derived(
        session.gameState.result !== undefined &&
            session.gameState.winningPlayerIds.includes(playerState.playerId)
    )
    const size = $derived(session.gameState.board.size as BoardSize)
    const color = $derived(session.color(playerState.playerId))
    const reserve = $derived(session.gameState.board.reserve(color))
    const flats = $derived(session.gameState.board.flatCount(color))
    const komi = $derived(color === Color.Black ? session.komi : 0)

    const options = $derived({ flat: false, square: session.squarePieces, turns: 0 })
    const stoneLook = $derived(
        lookOf(size, pieceIdsOf(size, color, PieceKind.Stone)[0], 'flat', options)
    )
    const capLook = $derived(
        lookOf(size, pieceIdsOf(size, color, PieceKind.Capstone)[0], 'capstone', options)
    )
</script>

<div class="tray" class:active={isActive}>
    <div
        class="flex items-center gap-2 rounded-t-[10px] px-3 py-1 font-semibold"
        style:background={session.colors.getPlayerBgColorValue(playerState.playerId)}
        style:color={session.colors.getPlayerTextColorValue(playerState.playerId)}
    >
        <span class="truncate text-[17px]">{session.getPlayerName(playerState.playerId)}</span>
        <span class="ms-auto text-[13px] tracking-[0.12em] whitespace-nowrap uppercase">
            {#if isWinner}Winner{:else if isActive}Playing{/if}
        </span>
    </div>
    <div class="body">
        <span class="count">
            <strong>{reserve.stones}</strong>
            <PieceIcon look={stoneLook} height={24} />
            <span class="caption">stones</span>
        </span>
        <span class="count">
            <strong>{reserve.capstones}</strong>
            <span class:spent={reserve.capstones === 0}
                ><PieceIcon look={capLook} height={30} /></span
            >
        </span>
        <span
            class="count flats"
            title="Flat stones on top of stacks, which decide a game without a road"
        >
            <strong
                >{flats}{#if komi > 0}<span class="komi">+{komi}</span>{/if}</strong
            >
            <span class="caption">flats</span>
        </span>
    </div>
</div>

<style>
    .tray {
        border-radius: 12px;
        background: var(--tak-panel);
        box-shadow:
            inset 0 0 0 1px var(--tak-panel-edge),
            var(--tak-panel-shadow);
        color: var(--tak-ink);
        overflow: hidden;
    }

    .tray.active {
        box-shadow:
            inset 0 0 0 2px var(--tak-target),
            var(--tak-panel-shadow);
    }

    .body {
        display: flex;
        align-items: center;
        gap: 14px;
        padding: 6px 12px;
    }

    .count {
        display: inline-flex;
        align-items: center;
        gap: 5px;
    }

    .count strong {
        min-width: 2ch;
        font-size: 21px;
        text-align: end;
        font-variant-numeric: tabular-nums;
    }

    .flats {
        margin-inline-start: auto;
    }

    .komi {
        font-size: 13px;
        font-weight: 600;
        color: var(--tak-ink-quiet);
    }

    .caption {
        font-size: 13px;
        letter-spacing: 0.08em;
        color: var(--tak-ink-quiet);
    }

    .spent {
        opacity: 0.25;
    }
</style>

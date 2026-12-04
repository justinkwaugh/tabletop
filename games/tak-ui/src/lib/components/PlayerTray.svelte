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
    import CapstoneSlot from './CapstoneSlot.svelte'
    import type { CardTicker } from '$lib/animators/cardTicker.js'

    let { playerState, ticker }: { playerState: HydratedTakPlayerState; ticker: CardTicker } =
        $props()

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
    // Each capstone of the set, those still in the reserve first.
    const capstones = $derived(
        pieceIdsOf(size, color, PieceKind.Capstone).map((id, index) => ({
            look: lookOf(size, id, 'capstone', options),
            gone: index >= reserve.capstones
        }))
    )
</script>

<div class="tray" class:active={isActive}>
    <div
        class="flex items-center gap-2 px-3 py-1 font-semibold"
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
            <span class="roll">
                <strong {@attach ticker.count(color, 'stones')}>{reserve.stones}</strong>
                <strong class="next" aria-hidden="true" {@attach ticker.next(color, 'stones')}
                ></strong>
            </span>
            <PieceIcon look={stoneLook} height={28} />
        </span>
        <span class="capstones">
            {#each capstones as capstone, index (index)}
                <CapstoneSlot
                    look={capstone.look}
                    gone={capstone.gone}
                    height={36}
                    place={ticker.capstone(color, index)}
                />
            {/each}
        </span>
        <span
            class="flats"
            title="Flat stones on top of stacks, which decide a game without a road"
        >
            <span class="count">
                <span class="roll">
                    <strong {@attach ticker.count(color, 'flats')}>{flats}</strong>
                    <strong class="next" aria-hidden="true" {@attach ticker.next(color, 'flats')}
                    ></strong>
                </span>
                <span class="caption">flats</span>
            </span>
            {#if komi > 0}<span class="komi">+{komi} komi</span>{/if}
        </span>
    </div>
</div>

<style>
    .tray {
        position: relative;
        border-radius: 12px;
        background: var(--tak-panel);
        box-shadow:
            inset 0 0 0 1px var(--tak-panel-edge),
            var(--tak-panel-shadow);
        color: var(--tak-ink);
        overflow: hidden;
    }

    /* The turn's ring goes over the name band too. */
    .tray.active::after {
        content: '';
        position: absolute;
        inset: 0;
        border-radius: inherit;
        box-shadow: inset 0 0 0 2px var(--tak-target);
        pointer-events: none;
    }

    .body {
        display: flex;
        align-items: center;
        gap: 14px;
        min-height: 64px;
        padding: 8px 12px;
    }

    .count {
        display: inline-flex;
        align-items: center;
        gap: 5px;
    }

    .count strong {
        min-width: 2ch;
        font-size: 22px;
        text-align: end;
        font-variant-numeric: tabular-nums;
    }

    /* As a count changes, the digits that change roll, clipped to the count's line. */
    /* A fixed width, room for any count, so what is beside it never shifts as digits roll. */
    .roll {
        display: inline-grid;
        justify-items: end;
        width: 2.3ch;
        overflow: hidden;
        font-size: 22px;
        font-weight: 700;
    }

    .roll > strong {
        grid-area: 1 / 1;
    }

    .next {
        visibility: hidden;
    }

    .capstones {
        display: inline-flex;
        gap: 4px;
    }

    .flats {
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        margin-inline-start: auto;
    }

    .komi {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        font-size: 13px;
        font-weight: 600;
        color: var(--tak-ink-quiet);
        white-space: nowrap;
    }

    .caption {
        font-size: 13px;
        letter-spacing: 0.08em;
        color: var(--tak-ink-quiet);
    }
</style>

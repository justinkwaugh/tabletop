<script lang="ts">
    import { goodsSize } from '$lib/model/goodsAsked.js'
    import type { PlateGood } from '$lib/model/ownPlate.js'
    import { payAcross, PayBox, type PayStand } from '$lib/model/payPlace.js'
    import type { PayPiece } from '$lib/model/plateRow.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import PaidTile from './PaidTile.svelte'
    import TileGoods from './TileGoods.svelte'

    /** R-4.3.3 `goods`: those a tile that feeds could give. */
    let {
        pieces,
        stand,
        goods
    }: {
        pieces: readonly PayPiece[]
        stand: PayStand
        goods: readonly PlateGood[] | undefined
    } = $props()

    const gameSession = getGameSession()
    let { box } = $derived(stand)
    let asked = $derived(gameSession.ownPlate?.goodsRoom)
    let across = $derived(
        payAcross(
            pieces.length,
            stand.columns,
            goods && asked ? goodsSize(asked, PayBox.press, stand.goodsAcross).width : 0
        )
    )
    let sent = $derived(pieces.every(({ pays }) => !pays.press))
</script>

<div
    class="room"
    class:ends-right={stand.at === 'right'}
    class:in-hand={stand.at === 'hand'}
    style:left="{box.x}px"
    style:top="{box.y}px"
    style:width="{box.width}px"
    style:height="{box.height}px"
    style:--across="{across}px"
    style:--press="{PayBox.press}px"
    style:--gap="{PayBox.gap}px"
    style:--pad="{stand.end - 2}px"
>
    <div
        class="box"
        class:sent
        role="group"
        aria-label="The tiles that can pay"
        data-pay-box={stand.at}
    >
        {#each pieces as { key, tileId, art, pays, held } (key)}
            <button
                type="button"
                class="tile"
                class:glows={pays.press}
                class:asked={pays.asking}
                aria-label={pays.label}
                aria-expanded={pays.asking}
                aria-pressed={pays.asking === undefined ? pays.brings !== undefined : undefined}
                data-tile-pays={tileId}
                data-tile-brings={pays.brings}
                onclick={() => gameSession.pressTilePays(pays)}
            >
                <span class="picture" aria-hidden="true" data-pay-piece={key}>
                    <PaidTile {art} {pays} size={PayBox.picture} />
                </span>
                {#if held > 1}
                    <b class="held" aria-hidden="true">{held}</b>
                {/if}
            </button>
        {/each}
        {#if goods}
            <div class="lined">
                <TileGoods
                    {goods}
                    paint={gameSession.paintOf(gameSession.myPlayerId ?? '')}
                    phone
                    across={stand.goodsAcross}
                    press={(choice) => gameSession.pressDraftChoice(choice)}
                />
            </div>
        {/if}
    </div>
</div>

<style>
    .room {
        position: absolute;
        z-index: 26;
        display: flex;
        align-items: flex-start;
        pointer-events: none;
    }

    .in-hand {
        z-index: 31;
    }

    .ends-right,
    .ends-right .box {
        justify-content: flex-end;
    }

    .box {
        display: flex;
        box-sizing: border-box;
        width: calc(var(--across) + 2 * var(--pad) + 4px);
        flex-wrap: wrap;
        gap: var(--gap);
        padding: var(--pad);
        border: 2px solid var(--feudum-text-muted);
        border-radius: 11px;
        background: var(--feudum-primary);
        box-shadow: 0 4px 14px color-mix(in srgb, var(--feudum-halo) 60%, transparent);
        pointer-events: auto;
    }

    .box.sent {
        border-color: transparent;
        background: none;
        box-shadow: none;
    }

    .tile {
        position: relative;
        display: grid;
        width: var(--press);
        height: var(--press);
        place-items: center;
        border-radius: 9px;
        line-height: 0;
        cursor: pointer;
    }

    .tile.glows {
        outline: 2px solid var(--feudum-accent);
        outline-offset: -1px;
        box-shadow: 0 0 9px 2px color-mix(in srgb, var(--feudum-accent) 85%, transparent);
    }

    .tile.asked {
        box-shadow: none;
    }

    .lined {
        display: flex;
        width: 100%;
        box-sizing: border-box;
        justify-content: center;
        padding-top: 4px;
        border-top: 2px solid var(--feudum-frame);
    }

    .tile:focus-visible {
        outline: 2px solid var(--feudum-text);
    }

    .held {
        position: absolute;
        right: 2px;
        bottom: 2px;
        min-width: 16px;
        border-radius: 8px;
        background: var(--feudum-primary);
        color: var(--feudum-accent-light);
        font: 800 13px/16px var(--feudum-font-number);
        text-align: center;
    }
</style>

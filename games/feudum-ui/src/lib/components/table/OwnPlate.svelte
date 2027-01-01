<script lang="ts">
    import { onDestroy } from 'svelte'
    import GoodToken from '$lib/components/pieces/GoodToken.svelte'
    import PieceShadow from '$lib/components/pieces/PieceShadow.svelte'
    import SeatToken from '$lib/components/pieces/SeatToken.svelte'
    import ShillingToken from '$lib/components/pieces/ShillingToken.svelte'
    import VesselToken from '$lib/components/pieces/VesselToken.svelte'
    import { goodsIn } from '$lib/model/goodsAsked.js'
    import type { OwnPlateView, PlateCell } from '$lib/model/ownPlate.js'
    import { plateOutline } from '$lib/model/pieceOutline.js'
    import {
        boxPiecesOf,
        countWidth,
        heldKeysOf,
        PhoneBox,
        phoneRowsOf,
        plateRowOf,
        type HeldCell,
        type HeldGroup
    } from '$lib/model/plateRow.js'
    import type { SeatPaint } from '$lib/model/seatPaint.js'
    import type { TilePays } from '$lib/model/tileCover.js'
    import { crossesEdge } from '$lib/utils/pointerEdge.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import PaidTile from './PaidTile.svelte'
    import PlateTag from './PlateTag.svelte'
    import SulfurSplits from './SulfurSplits.svelte'
    import TileGoods from './TileGoods.svelte'

    let {
        plate,
        paint,
        phone,
        sideways,
        room
    }: {
        plate: OwnPlateView
        paint: SeatPaint
        phone: boolean
        sideways: boolean
        room: number
    } = $props()

    const gameSession = getGameSession()
    const { layers } = gameSession
    const { hangs } = gameSession.feedTable
    const owner = {}
    onDestroy(() => {
        gameSession.leaveRow(owner)
        layers.closeHeld()
    })

    const ChoicePicture = { desk: 44, phone: PhoneBox.picture }

    let { items, sizes } = $derived(plateRowOf(plate.cells, phone, room, plate.stands))
    let side = $derived(items.filter(({ kind }) => kind === 'tile' || kind === 'vessel').length > 1)
    let group = $derived(items.find((item) => item.kind === 'held'))
    let tilePicked = $derived(
        group?.pieces.find(({ kind, choice }) => kind === 'tile' && choice?.picked)
    )
    /** R-4.4-H1 */
    let paying = $derived(!phone && group?.pieces.some(({ pays }) => pays) === true)
    let open = $derived(layers.heldOpenOf === plate.playerId || tilePicked !== undefined || paying)
    let fromTile = $derived(
        items.length -
            items.findIndex(
                (item) => item.kind === 'tile' && (item.choice?.picked || item.pays?.asking)
            )
    )
    let fromFirst = $derived(items.length - items.findIndex(({ kind }) => kind === 'tile'))
    /** R-4.3.3 One good alone is no question. */
    let mayAsk = $derived(
        !phone && plate.goodsRoom && goodsIn(plate.goodsRoom) > 1 ? plate.goodsRoom : undefined
    )
    /** R-4.3.3 A phone asks it in the box of paying tiles. */
    let asking = $derived(plate.cells.some(({ pays }) => pays?.asking))
    let boxed = $derived(boxPiecesOf(group?.pieces ?? [], sideways))
    let close = $derived(sideways && phoneRowsOf(boxed) > 1)
    let row: HTMLElement | undefined = $state()

    function point(cell: PlateCell, event: PointerEvent | FocusEvent) {
        const touch = 'pointerType' in event && event.pointerType === 'touch'
        const lights = cell.choice?.lights
        if (lights && !touch) {
            gameSession.pointAtRow(owner, lights)
        }
    }

    function leave() {
        gameSession.leaveRow(owner)
    }

    function pointOver(cell: PlateCell, event: PointerEvent) {
        if (crossesEdge(event)) {
            point(cell, event)
        }
    }

    function leaveOut(event: PointerEvent) {
        if (crossesEdge(event)) {
            leave()
        }
    }

    async function press({ choice }: Pick<PlateCell, 'choice'>) {
        leave()
        layers.closeHeld()
        if (choice) {
            await gameSession.pressDraftChoice(choice)
        }
    }

    async function pressHeld() {
        if (tilePicked) {
            await press(tilePicked)
        } else {
            layers.toggleHeld(plate.playerId)
        }
    }

    function pressElsewhere({ target }: PointerEvent) {
        if (open && !(target instanceof Node && row?.contains(target))) {
            layers.closeHeld()
        }
    }

    /**
     * R-4.4-H1 The one picture is of the tile that paid. R-4.3.1 A tile on its way is not seen
     * before it lands.
     */
    const pictureOf = ({ pieces }: HeldGroup) =>
        pieces.find(({ pays }) => pays?.brings) ??
        pieces.find(({ joins }) => joins !== 'coming') ??
        pieces[0]
    const pickedIn = (group: HeldGroup) => group.pieces.some(({ choice }) => choice?.picked)
</script>

<svelte:window onpointerdown={pressElsewhere} />

{#snippet face(cell: PlateCell, size: number)}
    <PieceShadow outline={plateOutline(cell)} {size} />
    {#if cell.kind === 'good'}
        <GoodToken good={cell.good} {size} />
    {:else if cell.kind === 'shillings'}
        <ShillingToken value={1} {size} />
    {:else if cell.kind === 'markers'}
        <SeatToken kind="marker" {paint} {size} />
    {:else if cell.kind === 'discs'}
        <SeatToken kind="disc" {paint} {size} />
    {:else if cell.kind === 'tile'}
        <PaidTile art={cell.art} pays={cell.pays} {size} />
    {:else if cell.kind === 'vessel'}
        <VesselToken vessel={cell.vessel} {size} />
    {/if}
{/snippet}

{#snippet number(item: PlateCell | HeldGroup)}
    {#if item.shown}
        <b class="count" aria-hidden="true" style:width="{countWidth(item, sizes)}px">
            <span class="drawn" data-plate-number>{item.shown}</span>
        </b>
    {/if}
{/snippet}

{#snippet picture(cell: PlateCell)}
    <span class="picture" aria-hidden="true" data-plate-piece>
        {@render face(cell, sizes.picture)}
    </span>
    {@render number(cell)}
    {@render tagUnder([cell.key])}
{/snippet}

{#snippet tagUnder(keys: readonly string[])}
    {@const tag = keys
        .map((key) => gameSession.plateTallies.tagOf(plate.playerId, key))
        .find((one) => one !== undefined)}
    {@const staged = keys.map((key) => plate.staged?.get(key)).find((one) => one !== undefined)}
    {#if tag}
        {#key tag.id}
            <PlateTag {tag} small={sizes.smallTags} />
        {/key}
    {:else if staged !== undefined}
        {#key staged}
            <PlateTag tag={{ change: staged }} small={sizes.smallTags} stays close={sideways} />
        {/key}
    {/if}
{/snippet}

{#snippet heldChoice(cell: HeldCell)}
    <span class="picture" aria-hidden="true">
        {@render face(cell, phone ? ChoicePicture.phone : ChoicePicture.desk)}
    </span>
    {#if cell.shown}
        <b class="count" aria-hidden="true">{cell.shown}</b>
    {/if}
{/snippet}

{#snippet payPress(cell: PlateCell, pays: TilePays, held: boolean)}
    <button
        type="button"
        class="press {held ? 'choice' : 'cell'}"
        class:pays={pays.press}
        class:asked={pays.asking}
        aria-label={pays.label}
        aria-expanded={pays.asking}
        aria-pressed={pays.asking === undefined ? pays.brings !== undefined : undefined}
        data-plate-cell={held ? undefined : cell.key}
        data-plate-choice={held ? cell.key : undefined}
        data-plate-count={cell.count}
        data-tile-pays={cell.kind === 'tile' ? cell.tileId : undefined}
        data-tile-brings={pays.brings}
        onclick={() => gameSession.pressTilePays(pays)}
    >
        {#if cell.kind === 'tile' && held}
            {@render heldChoice(cell)}
        {:else}
            {@render picture(cell)}
        {/if}
    </button>
{/snippet}

<div
    class="plate"
    class:phone
    style:--cell-gap="{sizes.gap}px"
    style:--cell-least="{sizes.cell}px"
    style:--cell-pad="{sizes.pad}px"
    style:--count-gap="{sizes.beside}px"
    style:--number="{sizes.number}px"
    role="group"
    aria-label="Your pieces"
    data-own-plate={plate.playerId}
    bind:this={row}
>
    {#each items as item, index (item.key)}
        {@const away = side ? (index === items.length - 1 ? 'right' : 'left') : undefined}
        {#if item.kind === 'held'}
            <button
                type="button"
                class="cell press"
                class:picked={pickedIn(item)}
                aria-label={item.label}
                aria-expanded={open}
                title={item.label}
                data-plate-cell={item.key}
                data-plate-count={item.count}
                data-plate-holds={heldKeysOf(item.pieces)}
                data-plate-picked={pickedIn(item) ? '' : undefined}
                onclick={pressHeld}
            >
                <span class="picture" aria-hidden="true" data-plate-piece>
                    {@render face(pictureOf(item), sizes.picture)}
                </span>
                {@render number(item)}
                {@render tagUnder(item.pieces.map(({ key }) => key))}
            </button>
        {:else if item.pays && !phone}
            {@render payPress(item, item.pays, false)}
        {:else if item.choice?.press}
            <button
                type="button"
                class="cell press"
                class:picked={item.choice.picked}
                aria-label={item.choice.label}
                aria-pressed={item.choice.picked}
                title={item.label}
                data-away={away}
                data-plate-cell={item.key}
                data-plate-count={item.count}
                data-plate-picked={item.choice.picked ? '' : undefined}
                onclick={() => press(item)}
                onpointerover={(event) => pointOver(item, event)}
                onpointerout={leaveOut}
                onfocusin={(event) => point(item, event)}
                onfocusout={leave}
            >
                {@render picture(item)}
            </button>
        {:else}
            <span
                class="cell"
                class:pays={item.pays?.press && !gameSession.feastPaid}
                class:dim={item.dim}
                class:coming={item.joins === 'coming' || (item.pays && !item.pays.press)}
                role="img"
                aria-label={item.label}
                title={item.label}
                data-plate-cell={item.key}
                data-plate-count={item.count}
                data-plate-dim={item.dim ? '' : undefined}
            >
                {@render picture(item)}
            </span>
        {/if}
    {/each}
    {#if mayAsk}
        <div
            class="under kept"
            class:box={group}
            class:hung={!group}
            style:--from-tile={fromFirst}
            style:--room="{room}px"
            aria-hidden="true"
            data-plate-room
            {@attach hangs}
        >
            {#if group}
                <div class="pieces">
                    {#each boxed as cell (cell.key)}
                        <span class="choice">{@render heldChoice(cell)}</span>
                    {/each}
                </div>
            {/if}
            <div class:lined={group}><TileGoods room={mayAsk} {paint} {phone} /></div>
        </div>
    {/if}
    {#if plate.sulfurSplits}
        <div class="under hung" class:sulfur={!phone} data-plate-sulfur {@attach hangs}>
            <SulfurSplits
                splits={plate.sulfurSplits}
                {paint}
                {phone}
                press={(split) => gameSession.storeSulfur(split)}
            />
        </div>
    {/if}
    {#if group && open}
        <div
            class="under box"
            class:close
            style:--room="{room}px"
            style:--phone-box="{PhoneBox.width}px"
            data-plate-choices
            {@attach hangs}
        >
            <div class="pieces" role="group" aria-label="Your tiles and vessels">
                {#each boxed as cell (cell.key)}
                    {#if cell.pays}
                        {@render payPress(cell, cell.pays, true)}
                    {:else if cell.choice?.press}
                        <button
                            type="button"
                            class="choice press"
                            class:picked={cell.choice.picked}
                            aria-label={cell.choice.label}
                            aria-pressed={cell.choice.picked}
                            title={cell.label}
                            data-plate-choice={heldKeysOf(cell.holds)}
                            onclick={() => press(cell)}
                            onpointerover={(event) => pointOver(cell, event)}
                            onpointerout={leaveOut}
                            onfocusin={(event) => point(cell, event)}
                            onfocusout={leave}
                        >
                            {@render heldChoice(cell)}
                        </button>
                    {:else}
                        <span
                            class="choice"
                            role="img"
                            aria-label={cell.label}
                            title={cell.label}
                            data-plate-choice={heldKeysOf(cell.holds)}
                        >
                            {@render heldChoice(cell)}
                        </span>
                    {/if}
                {/each}
            </div>
            {#if plate.goods}
                <div class="lined">
                    <TileGoods
                        goods={plate.goods}
                        {paint}
                        {phone}
                        press={(choice) => press({ choice })}
                    />
                </div>
            {/if}
        </div>
    {:else if plate.goods && !(phone && asking)}
        <div
            class="under hung"
            class:asking
            style:--from-tile={fromTile}
            data-plate-goods-box
            {@attach hangs}
        >
            <TileGoods goods={plate.goods} {paint} {phone} press={(choice) => press({ choice })} />
        </div>
    {/if}
</div>

<style>
    .plate {
        position: relative;
        display: flex;
        justify-content: center;
        align-items: stretch;
        gap: var(--cell-gap);
        padding: 4px 10px;
        border: 2px solid var(--feudum-text-muted);
        border-radius: 11px;
        background: var(--feudum-primary);
        box-shadow: 0 4px 14px color-mix(in srgb, var(--feudum-halo) 60%, transparent);
    }

    .plate.phone {
        padding: 3px 5px;
        border-radius: 10px;
    }

    .cell {
        position: relative;
        display: flex;
        flex-shrink: 0;
        align-items: center;
        justify-content: center;
        gap: var(--count-gap);
        min-width: var(--cell-least);
        min-height: 32px;
        padding-inline: var(--cell-pad);
        border-radius: 6px;
        line-height: 0;
    }

    .phone .cell {
        min-height: 17px;
    }

    /*
     * R-4.3.1 A cell kept for a tile on its way in, or out of a phone's box: laid out, not drawn.
     */
    .coming {
        visibility: hidden;
    }

    .dim .picture,
    .dim .count {
        opacity: 0.4;
    }

    .picture {
        display: grid;
    }

    .picture > :global(*) {
        grid-area: 1 / 1;
    }

    .count {
        color: var(--feudum-accent-light);
        font: 800 var(--number) / 1 var(--feudum-font-number);
        font-variant-numeric: tabular-nums;
        text-align: left;
        white-space: nowrap;
    }

    .drawn {
        position: relative;
        z-index: 1;
    }

    .press {
        cursor: pointer;
    }

    .press:hover {
        background: var(--feudum-primary-hover);
    }

    .press.picked {
        outline: 2px solid var(--feudum-accent);
        outline-offset: 1px;
    }

    .pays {
        outline: 2px solid var(--feudum-accent);
        outline-offset: 1px;
        box-shadow: 0 0 9px 3px color-mix(in srgb, var(--feudum-accent) 80%, transparent);
    }

    .pays.asked {
        box-shadow: none;
    }

    .press:focus-visible {
        outline: 2px solid var(--feudum-text);
        outline-offset: 2px;
    }

    .cell.press::after {
        content: '';
        position: absolute;
        inset: -6px calc(var(--cell-gap) / -2);
    }

    .phone .cell.press::after {
        z-index: 1;
        inset: auto;
        top: 50%;
        left: 50%;
        width: max(100%, 44px);
        height: 44px;
        transform: translate(-50%, var(--press-up, -50%));
    }

    .phone .cell.press[data-away='left']::after {
        right: 0;
        left: auto;
        transform: translateY(var(--press-up, -50%));
    }

    .phone .cell.press[data-away='right']::after {
        left: 0;
        transform: translateY(var(--press-up, -50%));
    }

    .under {
        position: absolute;
        z-index: 35;
        right: 0;
        width: max-content;
        background: var(--feudum-primary);
        box-shadow: 0 4px 14px color-mix(in srgb, var(--feudum-halo) 60%, transparent);
    }

    .box {
        top: calc(100% + 6px + var(--under-undo, 0px));
        display: grid;
        max-width: max(100%, (100% + var(--room)) / 2);
        padding: 6px;
        border: 2px solid var(--feudum-text-muted);
        border-radius: 11px;
    }

    .pieces {
        display: flex;
        flex-wrap: wrap;
        justify-content: flex-end;
        gap: 4px;
    }

    .hung {
        top: calc(100% + 8px);
        min-width: calc(
            var(--from-tile) * (var(--cell-least) + var(--cell-gap)) - var(--cell-gap) + 12px
        );
        padding: 5px;
        border: 2px solid var(--feudum-accent);
        border-radius: 12px;
    }

    .hung.sulfur {
        right: auto;
        left: 0;
    }

    .hung.asking {
        border-color: var(--feudum-text-muted);
    }

    .kept {
        visibility: hidden;
    }

    .lined {
        display: flex;
        justify-content: center;
        margin-top: 4px;
        padding-top: 4px;
        border-top: 1.5px solid var(--feudum-frame);
    }

    .phone .under {
        right: var(--box-right, 50%);
        transform: var(--box-shift, translateX(50%));
    }

    .phone .box {
        width: var(--phone-box);
        max-width: none;
    }

    .phone .box.close {
        padding-block: 2px 1px;
    }

    .close .pieces {
        row-gap: 0;
    }

    .close .lined {
        margin-top: 2px;
        padding-top: 1px;
    }

    .close .picked {
        outline-offset: 0;
    }

    .choice {
        display: flex;
        min-width: 48px;
        height: 48px;
        align-items: center;
        justify-content: center;
        gap: 3px;
        padding-inline: 2px;
        border-radius: 8px;
        line-height: 0;
    }

    .phone .choice {
        min-width: 44px;
        height: 44px;
    }

    .phone .choice .count {
        font-size: 15px;
    }
</style>

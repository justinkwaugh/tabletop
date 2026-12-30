<script lang="ts">
    import type { Point, RectangleDimensions } from '@tabletop/common'
    import { GuildById } from '@tabletop/feudum'
    import { visualClientRect } from '@tabletop/frontend-components'
    import type { Snippet } from 'svelte'
    import type { Attachment } from 'svelte/attachments'
    import PickChrome from '$lib/components/map/PickChrome.svelte'
    import type { BoardChrome } from '$lib/model/boardChrome.js'
    import { reeveTarget } from '$lib/model/boardOffer.js'
    import { PressPixels } from '$lib/model/chipSize.js'
    import { cardOffBoards, chipShiftOf, guildGrownOf, readChipOf } from '$lib/model/guildRead.js'
    import {
        GrownScale,
        reeveGrownOf,
        reeveStandOf,
        type ReeveBoard
    } from '$lib/model/reeveGrown.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import {
        GuildAreaHeight,
        GuildAreaWidth,
        GuildAreas,
        uprightTurn
    } from '$lib/utils/boardGeometry.js'
    import { getBoardViewport } from '$lib/components/map/boardViewport.js'
    import { grownRoomOf, type GrownRoom } from '$lib/utils/grownRoom.js'
    import { CloseSeconds, growFrom, GrowSeconds, type GrownFrom } from '$lib/utils/growFrom.js'
    import { eachTableRest } from '$lib/utils/tableView.js'
    import { titleRootOf } from '$lib/utils/titleRoot.js'
    import GuildArea from './GuildArea.svelte'
    import StarsChip from './StarsChip.svelte'
    import UprightArea from './UprightArea.svelte'

    /** R-4.7 */
    let {
        board,
        sideways,
        view,
        reducedMotion,
        over = false,
        front = false,
        chipOnFoot = true,
        card
    }: {
        board: ReeveBoard
        sideways: boolean
        view: RectangleDimensions
        reducedMotion: boolean
        over?: boolean
        front?: boolean
        chipOnFoot?: boolean
        card?: Snippet
    } = $props()

    const gameSession = getGameSession()
    const { paintOf, colourPaintOf } = gameSession

    let measured = $state.raw<
        | {
              readonly room: GrownRoom
              readonly corner: Point | undefined
          }
        | undefined
    >(undefined)
    let cardSize = $state({ width: 0, height: 0 })
    let guild = $derived(board.guild)
    let placed = $derived.by(() => {
        if (!measured || (card && cardSize.width === 0)) {
            return undefined
        }
        const { room } = measured
        return guildGrownOf({
            ...room,
            slot: room.slots[guild],
            phone: true,
            sideways,
            ...(card ? { card: cardSize } : {})
        })
    })
    let cardAt = $derived(
        placed?.card &&
            measured &&
            cardOffBoards(
                placed.card,
                Object.values(measured.room.slots),
                measured.room.view.height,
                chipOnFoot
            )
    )
    let box = $derived(placed?.read)
    let at = $derived(GuildAreas[guild])
    let name = $derived(GuildById[guild].name)
    let target = $derived(reeveTarget(board.space))
    let seats = $derived(
        readChipOf(gameSession.gameState, guild, (playerId) => gameSession.getPlayerName(playerId))
    )
    let chipWidth = $state(0)
    let chipShift = $derived(
        placed && measured
            ? chipShiftOf({
                  board: placed.read.board,
                  drop: placed.chipDrop,
                  width: chipWidth,
                  ...(measured.room.zoomRow ? { zoomRow: measured.room.zoomRow } : {})
              })
            : 0
    )
    let asked = $derived.by(() => {
        const { offer } = board
        if (!box || !offer?.chip) {
            return undefined
        }
        const own = reeveGrownOf(board.space, box.board, offer.chip)
        const { pressBoxes: _table, ...shared } = gameSession.boardChrome
        const chrome: BoardChrome = {
            ...shared,
            offer: {
                targets: new Map([[target, { ...offer, chip: own.sized }]]),
                dimsRest: false
            }
        }
        return { own, chrome }
    })
    const finger = PressPixels / 2 / GrownScale
    let aside = $derived(Math.max(0, finger - (asked?.own.height ?? 0) / 2))
    /** R-4.7 A line as long as the disc is wide. */
    let stands = $derived.by(() => {
        if (!box) {
            return undefined
        }
        const { at: spot, reeve } = reeveStandOf(board.space, box.board)
        return { x: spot.x - reeve / 2, y: spot.y, width: reeve }
    })

    /**
     * Measured once the table stands still: a game opened at the question asks before its table has
     * come to rest.
     */
    const boardViewport = getBoardViewport()
    const measure: Attachment<HTMLElement> = (layer) => {
        const root = titleRootOf(layer)
        const viewport = view.width > 0 && view.height > 0 ? boardViewport() : undefined
        const under = over ? layer.parentElement : null
        const held = sideways
        return (
            viewport &&
            eachTableRest(viewport, () => {
                const room = grownRoomOf(root, viewport, gameSession.guildSlider.standOf, held)
                if (!room) {
                    // Only a view with no table drawn in it gives none, so no small board could ask
                    // either: the next rest measures again.
                    return
                }
                const around = under ? visualClientRect(under) : undefined
                measured = {
                    room,
                    corner: around
                        ? { x: room.corner.x - around.x, y: room.corner.y - around.y }
                        : undefined
                }
            })
        )
    }

    const grow = (_node: Element, places: GrownFrom) =>
        growFrom(places, reducedMotion ? 0 : GrowSeconds)
    const close = (_node: Element, places: GrownFrom) =>
        growFrom(places, board.closing && !reducedMotion ? CloseSeconds : 0)
</script>

<div
    class="reeve-layer"
    class:front
    style:left={measured?.corner ? `${measured.corner.x}px` : undefined}
    style:top={measured?.corner ? `${measured.corner.y}px` : undefined}
    data-guild-pick-layer
    data-reeve-layer
    {@attach measure}
>
    {#if card}
        <div
            class="pick-card"
            class:placed={cardAt !== undefined}
            style:left={cardAt ? `${cardAt.x}px` : undefined}
            style:top={cardAt ? `${cardAt.y}px` : undefined}
            bind:offsetWidth={cardSize.width}
            bind:offsetHeight={cardSize.height}
            data-pick-card
        >
            {@render card()}
        </div>
    {/if}
    {#each box && !board.closing ? [{ ...box, guild }] : [] as stand (stand.guild)}
        {@const places = { from: stand.slot, to: stand.board, turn: uprightTurn(guild) }}
        <div
            class="grown"
            style:left="{stand.board.x}px"
            style:top="{stand.board.y}px"
            style:width="{stand.board.width}px"
            style:height="{stand.board.height}px"
            role="group"
            aria-label="The {name} guild"
            data-guild-grown={guild}
            in:grow|global={places}
            out:close|global={places}
        >
            <UprightArea {guild} long={stand.board.height}>
                <svg
                    class="surface"
                    width={stand.board.height}
                    height={stand.board.width}
                    viewBox="{at.x} {at.y} {GuildAreaWidth} {GuildAreaHeight}"
                    pointer-events="none"
                    data-guild-grown-surface
                >
                    <GuildArea
                        {guild}
                        state={gameSession.gameState}
                        {paintOf}
                        {colourPaintOf}
                        x={at.x}
                        y={at.y}
                    />
                </svg>
            </UprightArea>
            {#if asked}
                {@const { own, chrome } = asked}
                <svg
                    class="question"
                    viewBox="0 0 {stand.board.width / GrownScale} {stand.board.height / GrownScale}"
                    pointer-events="none"
                >
                    <PickChrome
                        {target}
                        {chrome}
                        at={own.at}
                        width={own.height}
                        label="Reeve in {name}"
                        {finger}
                        past={{ left: aside, top: 0, right: aside, bottom: 0 }}
                        {own}
                    />
                </svg>
            {/if}
            {#if stands}
                <span
                    class="stands"
                    style:left="{stands.x}px"
                    style:top="{stands.y}px"
                    style:width="{stands.width}px"
                    aria-hidden="true"
                    data-reeve-stands={board.space}
                ></span>
            {/if}
            <StarsChip
                {seats}
                {paintOf}
                drop={placed?.chipDrop ?? 0}
                shift={chipShift}
                bind:width={chipWidth}
                data-guild-grown-chip
            />
        </div>
    {/each}
</div>

<style>
    .reeve-layer {
        position: absolute;
        inset: 0;
        z-index: 25;
        pointer-events: none;
    }

    .reeve-layer.front {
        z-index: 31;
    }

    .pick-card {
        position: absolute;
        top: 0;
        left: 0;
        visibility: hidden;
    }

    .pick-card :global(:is(button, [role='button'])) {
        pointer-events: auto;
    }

    .pick-card.placed {
        visibility: visible;
    }

    .grown {
        position: absolute;
        outline: 3px solid var(--feudum-accent);
        border-radius: 6px;
        background: var(--feudum-surface);
        box-shadow: 0 8px 24px color-mix(in srgb, var(--feudum-halo) 70%, transparent);
        transform-origin: center;
        pointer-events: auto;
        touch-action: none;
    }

    .surface {
        overflow: visible;
    }

    .question {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        overflow: visible;
    }

    .stands {
        position: absolute;
        height: 0;
        pointer-events: none;
    }
</style>

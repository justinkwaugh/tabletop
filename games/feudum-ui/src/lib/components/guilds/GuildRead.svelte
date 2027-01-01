<script lang="ts">
    import type { BoundingBox } from '@tabletop/common'
    import { GuildById, type GuildId } from '@tabletop/feudum'
    import { visualClientRect } from '@tabletop/frontend-components'
    import { untrack } from 'svelte'
    import type { Attachment } from 'svelte/attachments'
    import BoardMotionLayer from '$lib/components/map/BoardMotionLayer.svelte'
    import { isPickable } from '$lib/model/boardChrome.js'
    import { guildTarget, roleOf } from '$lib/model/boardOffer.js'
    import { ChipDrop, guildGrownOf, readChipOf, type GuildReadBox } from '$lib/model/guildRead.js'
    import { guildNoteOf } from '$lib/model/rulesText.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import {
        GuildAreaHeight,
        GuildAreaWidth,
        GuildAreas,
        guildAreaAt,
        uprightTurn
    } from '$lib/utils/boardGeometry.js'
    import { getBoardViewport } from '$lib/components/map/boardViewport.js'
    import { grownRoomOf } from '$lib/utils/grownRoom.js'
    import { growFrom, GrowSeconds, type GrownFrom } from '$lib/utils/growFrom.js'
    import { titleRootOf } from '$lib/utils/titleRoot.js'
    import { setTableLayers } from '$lib/components/table/tableLayersContext.js'
    import GuildArea from './GuildArea.svelte'
    import StarsChip from './StarsChip.svelte'
    import UprightArea from './UprightArea.svelte'

    let {
        guild,
        phone,
        sideways,
        reducedMotion,
        onClose
    }: {
        guild: GuildId
        phone: boolean
        sideways: boolean
        reducedMotion: boolean
        onClose: () => void
    } = $props()

    const gameSession = getGameSession()
    setTableLayers(undefined)
    const { paintOf, colourPaintOf } = gameSession

    let box: GuildReadBox | undefined = $state.raw(undefined)
    let chipDrop = $state(ChipDrop)
    /** R-1.3 The rules in words, for a screen reader: the board shows them in its own print. */
    let note = $derived(guildNoteOf(guild))
    const noteId = $props.id()
    let lit = $derived(isPickable(roleOf(gameSession.boardChrome.offer, guildTarget(guild))))
    let name = $derived(GuildById[guild].name)
    let at = $derived(GuildAreas[guild])
    let turn = $derived(uprightTurn(guild))
    let chip = $derived(
        readChipOf(gameSession.gameState, guild, (playerId) => gameSession.getPlayerName(playerId))
    )
    let tokens = $derived(
        gameSession.boardAnimator.tokens.filter(({ place }) => guildAreaAt(place) === guild)
    )

    const boardViewport = getBoardViewport()
    const place: Attachment<HTMLElement> = (layer) => {
        const held = { phone, sideways }
        const root = titleRootOf(layer)
        const view = boardViewport()
        const measure = () => {
            const room = untrack(() =>
                grownRoomOf(root, view, gameSession.guildSlider.standOf, sideways)
            )
            if (!room) {
                return
            }
            const origin = visualClientRect(layer)
            const card = root.querySelector('[data-pick-card]')
            const inView = ({ x, y, width, height }: BoundingBox): BoundingBox => ({
                x: x - room.corner.x,
                y: y - room.corner.y,
                width,
                height
            })
            const placed = untrack(() =>
                guildGrownOf({
                    ...room,
                    slot: room.slots[guild],
                    ...held,
                    ...(card ? { played: inView(visualClientRect(card)) } : {})
                })
            )
            const onLayer = (one: BoundingBox): BoundingBox => ({
                ...one,
                x: one.x + room.corner.x - origin.x,
                y: one.y + room.corner.y - origin.y
            })
            chipDrop = placed.chipDrop
            box = { slot: onLayer(placed.read.slot), board: onLayer(placed.read.board) }
        }
        let frame = 0
        // The next frame, once the table has fitted itself to its new view.
        const observer = new ResizeObserver(() => {
            cancelAnimationFrame(frame)
            frame = requestAnimationFrame(measure)
        })
        observer.observe(layer)
        if (view) {
            observer.observe(view)
        }
        untrack(measure)
        return () => {
            cancelAnimationFrame(frame)
            observer.disconnect()
        }
    }

    const grow = (_node: Element, places: GrownFrom) =>
        growFrom(places, reducedMotion ? 0 : GrowSeconds)
</script>

<div
    class="read-layer"
    role="dialog"
    aria-label="The {name} guild"
    data-table-layer="guild-read"
    {@attach place}
>
    <button
        type="button"
        class="backdrop"
        aria-label="Put the {name} guild back"
        data-backdrop
        onclick={onClose}
    ></button>
    {#if box}
        <button
            type="button"
            class="grown"
            class:lit
            style:left="{box.board.x}px"
            style:top="{box.board.y}px"
            style:width="{box.board.width}px"
            style:height="{box.board.height}px"
            aria-label="Put the {name} guild back"
            aria-describedby={note ? noteId : undefined}
            data-guild-read={guild}
            data-read-lit={lit ? '' : undefined}
            onclick={onClose}
            in:grow|global={{ from: box.slot, to: box.board, turn }}
            out:grow|global={{ from: box.slot, to: box.board, turn }}
        >
            <UprightArea {guild} long={box.board.height}>
                <svg
                    class="surface"
                    width={box.board.height}
                    height={box.board.width}
                    viewBox="{at.x} {at.y} {GuildAreaWidth} {GuildAreaHeight}"
                    pointer-events="none"
                    data-guild-read-surface
                    use:gameSession.boardAnimator.attachArea={guild}
                >
                    <GuildArea
                        {guild}
                        state={gameSession.gameState}
                        {paintOf}
                        {colourPaintOf}
                        x={at.x}
                        y={at.y}
                    />
                    <g data-layer="motion"
                        ><BoardMotionLayer {tokens} {paintOf} {colourPaintOf} /></g
                    >
                </svg>
            </UprightArea>
            <StarsChip seats={chip} {paintOf} drop={chipDrop} data-guild-read-chip />
        </button>
    {/if}
    {#if note}
        <p id={noteId} hidden data-guild-read-words>
            {#each note.lines as { term, text } (term)}{term}. {text}
            {/each}
        </p>
    {/if}
</div>

<style>
    .read-layer {
        position: fixed;
        inset: 0;
        z-index: 50;
    }

    .backdrop {
        position: absolute;
        inset: 0;
        cursor: default;
        background: transparent;
    }

    .grown {
        position: absolute;
        padding: 0;
        outline: 2px solid var(--feudum-gilt);
        border-radius: 6px;
        background: var(--feudum-surface);
        box-shadow: 0 8px 24px color-mix(in srgb, var(--feudum-halo) 70%, transparent);
        cursor: zoom-out;
        transform-origin: center;
    }

    .grown.lit {
        outline: 3px solid var(--feudum-accent);
        box-shadow: 0 0 22px 4px color-mix(in srgb, var(--feudum-accent) 55%, transparent);
    }

    .surface {
        overflow: visible;
    }
</style>

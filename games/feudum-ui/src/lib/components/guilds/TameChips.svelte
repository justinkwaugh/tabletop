<script lang="ts">
    import type { Point } from '@tabletop/common'
    import { MonsterIds, spaced } from '@tabletop/feudum'
    import DeclineMark from '$lib/components/map/DeclineMark.svelte'
    import PickChip from '$lib/components/map/PickChip.svelte'
    import type { BoardChip } from '$lib/model/boardOffer.js'
    import { chipBox, crossBox, DeclinePress } from '$lib/model/chipPairs.js'
    import {
        clearShift,
        inTheView,
        type ChipRoom,
        type StandingBoard
    } from '$lib/model/chipRoom.js'
    import { chipSizesAt, DeclineGap, DeclineRadius } from '$lib/model/chipSize.js'
    import type { GrownTame } from '$lib/model/guildDraft.svelte.js'
    import { chipLayout } from '$lib/model/spaceChips.js'
    import { tamePlaces, type TamePlace, type TameStand } from '$lib/model/tameChips.js'
    import { uprightBox } from '$lib/model/tradeTabs.js'
    import { GuildBox, GuildViewBox } from '$lib/utils/boardGeometry.js'

    /** R-4.6.3, R-4.6-H10 */
    let {
        tames,
        turn,
        board,
        room,
        phone,
        sideways,
        press
    }: {
        tames: readonly GrownTame[]
        board: StandingBoard
        room: ChipRoom
        phone: boolean
        sideways: boolean
        turn: number
        press: (action: () => void) => () => void
    } = $props()

    let size = $derived(chipSizesAt(board.unit, phone).pressed)

    function chipOf({ monster, label }: Pick<GrownTame, 'monster' | 'label'>): BoardChip {
        return { kind: 'gain', tone: 'amber', label, art: [{ kind: 'monster', monster }], size }
    }

    let placed = $derived.by(() => {
        const standing = tames
            .map((tame) => ({
                tame,
                chip: chipOf(tame),
                picture: {
                    ...uprightBox({ ...tame.at, width: 0, height: 0 }, turn),
                    slot: MonsterIds.indexOf(tame.monster)
                }
            }))
            .toSorted((one, other) => one.picture.x - other.picture.x)
        const layouts = standing.map(({ chip }) => chipLayout(chip))
        const placesAt = (at: TameStand['at']) =>
            tamePlaces(
                standing.map(({ picture }) => picture),
                {
                    chip: {
                        width: Math.max(0, ...layouts.map(({ width }) => width)),
                        height: Math.max(0, ...layouts.map(({ height }) => height))
                    },
                    cross: { radius: DeclineRadius * size.unit, gap: DeclineGap * size.unit },
                    pixel: size.pixel,
                    at
                }
            )
        const crossesOf = (places: readonly TamePlace[]) =>
            places.map(({ cross }) => inTheView(crossBox(size, cross), board))
        const beside = placesAt('beside')
        const places = !sideways
            ? placesAt(phone ? 'foot' : 'heads')
            : crossesOf(beside).every((cross) => room.within.every(({ x }) => cross.x >= x))
              ? beside
              : placesAt('line')
        const shift = clearShift(
            [
                ...standing.map(({ chip }, index) =>
                    inTheView(chipBox(chip, places[index].chip), board)
                ),
                ...crossesOf(places)
            ],
            room
        )
        const moved = ({ x, y }: Point): Point => ({
            x: x + shift.x / board.unit,
            y: y + shift.y / board.unit
        })
        return standing.map(({ tame, chip }, index) => ({
            tame,
            chip,
            at: moved(places[index].chip),
            cross: moved(places[index].cross)
        }))
    })
    let toChip = $derived(DeclinePress.before * size.unit)

    function onKey(action: () => void) {
        return (event: KeyboardEvent) => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                action()
            }
        }
    }
</script>

<svg
    class="tame-layer"
    viewBox={GuildViewBox}
    width={GuildBox.width}
    height={GuildBox.height}
    pointer-events="none"
    data-tame-layer
>
    <g
        transform="translate({GuildBox.width / 2} {GuildBox.height /
            2}) rotate({-turn}) translate({-GuildBox.height / 2} {-GuildBox.width / 2})"
    >
        {#each placed as { tame, chip, at, cross } (tame.monster)}
            <g
                transform="translate({at.x} {at.y})"
                role="button"
                tabindex="0"
                aria-label={tame.label}
                data-tame-chip={tame.monster}
                onkeydown={onKey(press(tame.press))}
            >
                <PickChip {chip} press={press(tame.press)} />
            </g>
            <g data-tame-cross={tame.monster}>
                <DeclineMark
                    x={cross.x}
                    y={cross.y}
                    label={tame.label}
                    name="Leave the {spaced(tame.monster)} untamed"
                    mirrored={sideways}
                    {size}
                    {...sideways
                        ? {}
                        : { reach: { up: size.press, down: toChip }, right: size.press }}
                    press={press(tame.decline)}
                />
            </g>
        {/each}
    </g>
</svg>

<style>
    .tame-layer {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        overflow: visible;
    }
</style>

<script lang="ts">
    import type { BoundingBox, Point } from '@tabletop/common'
    import { tick } from 'svelte'
    import BrokenSword from '$lib/components/pieces/BrokenSword.svelte'
    import CrossedSwords from '$lib/components/pieces/CrossedSwords.svelte'
    import SeatToken from '$lib/components/pieces/SeatToken.svelte'
    import ShieldMark from '$lib/components/pieces/ShieldMark.svelte'
    import type { BoardChip, BoardOffer } from '$lib/model/boardOffer.js'
    import { chipBox, crossBox } from '$lib/model/chipPairs.js'
    import { pressReach, type PressReach } from '$lib/model/chipPress.js'
    import { PlainSizes, sizeOf, type ChipSize } from '$lib/model/chipSize.js'
    import {
        Tally,
        TallyWidth,
        rowPresses,
        rowSize,
        tallyRows,
        starveSendAt,
        type AnswerPlace,
        type BoardAnswer,
        type BoardFight,
        type BoardStarveSend,
        type FightPlace
    } from '$lib/model/fightBoard.js'
    import type { FightTally } from '$lib/model/fightTally.js'
    import type { SeatPaint } from '$lib/model/seatPaint.js'
    import { answers } from '$lib/utils/answers.js'
    import { focusedIn, handFocusOn } from '$lib/utils/heldFocus.js'
    import DeclineMark from './DeclineMark.svelte'
    import FightPicture from './FightPicture.svelte'
    import PickChip from './PickChip.svelte'

    /** R-4.8.2, R-3.14-H1 */
    let {
        fight,
        place,
        starve,
        answer,
        answerAt,
        offer,
        size = PlainSizes.pressed,
        pressBoxes = [],
        paintOf,
        markerPaint
    }: {
        fight?: BoardFight
        place?: FightPlace
        starve?: BoardStarveSend
        answer?: BoardAnswer
        answerAt?: AnswerPlace
        offer: BoardOffer
        size?: ChipSize
        pressBoxes?: readonly BoundingBox[]
        paintOf: (playerId: string) => SeatPaint
        markerPaint?: SeatPaint
    } = $props()

    const Piece = Tally.piece
    const EntrySize = 22
    const TotalSize = 23
    const Fill = 'var(--feudum-tally)'
    const Ring = { radius: Tally.disc / 2 + 4, width: 3.5 } as const
    const GlowRadius = Tally.disc / 2 + 7
    const BetweenSwords = 34
    const SendSwords = 28

    function sideOf(tally: FightTally, side: 'attack' | 'defence') {
        const attacks = side === 'attack'
        const entries = tally[side]
        const x = attacks ? Tally.pad : TallyWidth - Tally.pad - Tally.column
        const rows = tallyRows(tally)
        const lift = ((rows - entries.length) * Tally.row) / 2
        return {
            side,
            entries,
            paint: paintOf(attacks ? tally.attackerId : tally.defenderId),
            total: tally.strength[side].total,
            wins: attacks === tally.strength.attackerWins,
            x,
            y: Tally.pad + lift,
            height: rows * Tally.row + Tally.total + Tally.foot - lift,
            totalAt: {
                x: x + Tally.column / 2,
                y: Tally.pad + rows * Tally.row + Tally.total / 2
            }
        }
    }

    let starveAt = $derived(starve && starveSendAt(offer, starve))

    const crossReach = (at: Point) => pressReach(crossBox(size, at), size.press, pressBoxes)

    let presses = $derived(place ? rowPresses(place, pressBoxes) : [])

    let panel: SVGGElement | undefined = $state()
    let sendPress: SVGRectElement | undefined = $state()

    /** A press that takes its own chip or cross away would lose the focus to the page. */
    function handsOn(press: () => void) {
        return () => {
            const held = panel && focusedIn(panel)
            const row = held?.closest('[data-commit-row]')
            const chips = [...(row?.querySelectorAll<SVGElement>('[data-chip-press]') ?? [])]
            const after = chips.slice(chips.findIndex((chip) => chip === held) + 1)
            press()
            void tick().then(() => {
                if (row) {
                    handFocusOn(held, () => after.find((chip) => chip.isConnected) ?? sendPress)
                }
            })
        }
    }

    function onKey(press: () => void) {
        return (event: KeyboardEvent) => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                press()
            }
        }
    }
</script>

{#snippet chipButton(
    chip: BoardChip,
    at: Point,
    press: () => void,
    placed?: PressReach,
    taken?: boolean
)}
    {@const box = chipBox(chip, at)}
    {@const reach = placed ?? pressReach(box, sizeOf(chip).press, pressBoxes)}
    <rect
        x={-box.width / 2}
        y={-reach.up}
        width={box.width}
        height={reach.up + reach.down}
        fill="transparent"
        role="button"
        tabindex="0"
        aria-label={chip.label}
        aria-pressed={taken}
        pointer-events="all"
        cursor="pointer"
        data-chip-press
        onkeydown={onKey(press)}
        {@attach answers(press)}
    ></rect>
{/snippet}

{#if fight && place}
    {@const { tally } = fight}
    {@const accent = fight.send?.press ? 'var(--feudum-accent)' : paintOf(tally.attackerId).fill}
    {@const { card, scale } = place}
    {@const sides = [sideOf(tally, 'attack'), sideOf(tally, 'defence')]}
    {@const height = card.height / scale}
    <g
        bind:this={panel}
        transform="translate({card.x} {card.y}) scale({scale})"
        data-fight-tally={tally.target}
        role="group"
        aria-label="Attack {tally.strength.attack.total}, defence {tally.strength.defence.total}"
    >
        <rect
            y="4"
            width={TallyWidth}
            {height}
            rx={Tally.corner}
            fill="var(--feudum-map-ink)"
            fill-opacity="0.45"
        ></rect>
        <rect
            width={TallyWidth}
            {height}
            rx={Tally.corner}
            fill={Fill}
            stroke={accent}
            stroke-width={Tally.rim}
            data-tally-panel
        ></rect>
        {#each sides as { side, entries, paint, total, wins, x, y, height: tall, totalAt } (side)}
            <rect
                {x}
                {y}
                width={Tally.column}
                height={tall}
                rx="9"
                fill={paint.fill}
                fill-opacity="0.2"
            ></rect>
            <g data-tally-side={side}>
                {#each entries as entry, index (index)}
                    {@const top = y + index * Tally.row}
                    <g role="img" aria-label={entry.label} data-tally-entry={entry.art.kind}>
                        <FightPicture
                            art={entry.art}
                            size={Piece}
                            x={x + 6}
                            y={top + (Tally.row - Piece) / 2}
                            {paintOf}
                        />
                        <text
                            x={x + 6 + Piece + 5}
                            y={top + Tally.row / 2 + 8}
                            font-size={EntrySize}
                            font-weight="800"
                            fill="var(--feudum-parchment-light)"
                            style:font-family="var(--feudum-font-number)"
                            >{index === 0 ? '' : '+'}{entry.value}</text
                        >
                    </g>
                {/each}
            </g>
            {#if wins}
                <circle
                    cx={totalAt.x}
                    cy={totalAt.y}
                    r={GlowRadius}
                    fill={accent}
                    fill-opacity="0.3"
                ></circle>
            {/if}
            {#if side === 'attack'}
                <SeatToken
                    kind="disc"
                    {paint}
                    size={Tally.disc}
                    x={totalAt.x - Tally.disc / 2}
                    y={totalAt.y - Tally.disc / 2}
                />
            {:else}
                <g data-motion="tally:shield">
                    <ShieldMark
                        {paint}
                        size={Tally.shield}
                        x={totalAt.x - Tally.shield / 2}
                        y={totalAt.y - Tally.shield / 2 - 1}
                    />
                </g>
            {/if}
            <g data-tally-total={side} data-wins={wins ? '' : undefined}>
                {#if wins}
                    <circle
                        cx={totalAt.x}
                        cy={totalAt.y}
                        r={Ring.radius}
                        fill="none"
                        stroke={accent}
                        stroke-width={Ring.width}
                        data-tally-ring
                    ></circle>
                {/if}
                <text
                    x={totalAt.x}
                    y={totalAt.y + 8}
                    text-anchor="middle"
                    font-size={TotalSize}
                    font-weight="800"
                    fill="var(--feudum-text)"
                    stroke="var(--feudum-halo)"
                    stroke-width="1"
                    stroke-opacity="0.35"
                    style:font-family="var(--feudum-font-number)">{total}</text
                >
            </g>
        {/each}
        <CrossedSwords
            size={BetweenSwords}
            x={(TallyWidth - BetweenSwords) / 2}
            y={Tally.pad + (tallyRows(tally) * Tally.row - BetweenSwords) / 2 + 3}
        />
    </g>
    {#if fight.send && place.send}
        {@const send = fight.send}
        {@const { at, press: reach } = place.send}
        {@const label = send.broken ? `${send.label}: it cannot win` : send.label}
        <g
            data-fight-send={send.broken ? 'broken' : 'crossed'}
            data-send-off={send.press ? undefined : ''}
        >
            <g transform="translate({at.x} {at.y}) scale({scale})">
                <rect
                    x={-Tally.tab.width / 2}
                    y={-Tally.tab.height / 2}
                    width={Tally.tab.width}
                    height={Tally.tab.height}
                    rx={Tally.tab.height / 2}
                    fill={Fill}
                    stroke={send.broken
                        ? `color-mix(in srgb, var(--feudum-danger) 60%, ${Fill})`
                        : accent}
                    stroke-width={Tally.rim}
                    data-send-tab
                ></rect>
                {#if send.broken}
                    <BrokenSword size={SendSwords} x={-SendSwords / 2} y={-SendSwords / 2} />
                {:else}
                    <CrossedSwords size={SendSwords} x={-SendSwords / 2} y={-SendSwords / 2} />
                {/if}
            </g>
            {#if send.press}
                {@const press = send.press}
                <rect
                    bind:this={sendPress}
                    x={reach.x}
                    y={reach.y}
                    width={reach.width}
                    height={reach.height}
                    rx={(Tally.tab.height * scale) / 2}
                    fill="transparent"
                    role="button"
                    tabindex="0"
                    aria-label={label}
                    pointer-events="all"
                    cursor="pointer"
                    onkeydown={onKey(press)}
                    {@attach answers(press)}
                ></rect>
            {/if}
        </g>
    {/if}
    {#each place.rows as { row, chips, cross }, index (row.key)}
        {@const reach = presses[index]}
        <g data-commit-row={row.key}>
            {#each chips as { at, chip }, each (each)}
                <g transform="translate({at.x} {at.y})" data-commit-chip={chip.chip.label}>
                    <PickChip chip={chip.chip} spent={chip.spent} paint={markerPaint} {paintOf} />
                    {#if chip.press}
                        {@render chipButton(
                            chip.chip,
                            at,
                            handsOn(chip.press),
                            reach.chips[each],
                            chip.taken
                        )}
                    {/if}
                </g>
            {/each}
            <DeclineMark
                x={cross.x}
                y={cross.y}
                label={row.cross.label}
                size={rowSize(row)}
                reach={reach.cross}
                right={reach.cross.right}
                press={handsOn(row.cross.press)}
            />
        </g>
    {/each}
{/if}
{#if answer && answerAt}
    <g data-answer={answer.target}>
        {#if answer.holds}
            <g
                transform="translate({answerAt.chip.x} {answerAt.chip.y})"
                data-answer-chip={answer.chip.label}
            >
                <PickChip
                    chip={answer.chip}
                    pressable={answer.press !== undefined}
                    spent={answer.press === undefined}
                    paint={markerPaint}
                    {paintOf}
                />
                {#if answer.press}
                    {@render chipButton(answer.chip, answerAt.chip, answer.press)}
                {/if}
            </g>
        {/if}
        <DeclineMark
            x={answerAt.cross.x}
            y={answerAt.cross.y}
            label={answer.cross.label}
            name={answer.cross.label}
            mirrored={answerAt.mirrored}
            {size}
            reach={crossReach(answerAt.cross)}
            press={answer.cross.press}
        />
    </g>
{/if}
{#if starve && starveAt}
    <g transform="translate({starveAt.x} {starveAt.y})" data-starve-send={starve.target}>
        <PickChip chip={starve.chip} pressable paint={markerPaint} {paintOf} />
        {@render chipButton(starve.chip, starveAt, starve.press)}
    </g>
{/if}

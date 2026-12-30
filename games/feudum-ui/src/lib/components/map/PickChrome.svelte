<script lang="ts">
    import type { Point } from '@tabletop/common'
    import {
        farOf,
        isBright,
        isPickable,
        isRefusable,
        pickLookOf,
        type BoardChrome
    } from '$lib/model/boardChrome.js'
    import { chipOf, declinesOf, roleOf, type BoardTarget } from '$lib/model/boardOffer.js'
    import { chipBox, crossBox, declineAt } from '$lib/model/chipPairs.js'
    import { pressReach } from '$lib/model/chipPress.js'
    import { sizeOf } from '$lib/model/chipSize.js'
    import { ownChipAt, ownChipRing, type OwnChipRing } from '$lib/model/ownChips.js'
    import { ringGlow, SecondRingGap, StepCountLook } from '$lib/model/pickLook.js'
    import { chipLayout } from '$lib/model/chipLayout.js'
    import type { PressReach as PastSides } from '$lib/model/pressRoom.js'
    import { answers } from '$lib/utils/answers.js'
    import DeclineMark from './DeclineMark.svelte'
    import { getMapCopy } from './mapCopy.js'
    import PickChip from './PickChip.svelte'
    import PickMotion from './PickMotion.svelte'

    const NoReach: PastSides = { left: 0, top: 0, right: 0, bottom: 0 }

    /** Drawn whatever the role, so a popup always has its anchor. */
    let {
        target,
        chrome,
        at,
        width,
        height = width,
        round = true,
        square = 14,
        label,
        drawsChip = true,
        piece = false,
        refuses = true,
        finger,
        past = NoReach,
        own
    }: {
        target: BoardTarget
        chrome: BoardChrome
        at: Point
        width: number
        height?: number
        round?: boolean
        square?: number
        label: string
        drawsChip?: boolean
        piece?: boolean
        refuses?: boolean
        finger?: number
        past?: PastSides
        own?: OwnChipRing
    } = $props()

    const picks = getMapCopy() === undefined
    const Halo = 5
    const ShadowOpacity = 0.45

    let role = $derived(roleOf(chrome.offer, target))
    let chip = $derived(chipOf(chrome.offer, target))
    let bright = $derived(isBright(chrome, target))
    let corner = $derived(round ? Math.min(width, height) / 2 : square)
    let look = $derived(chrome.runs === target ? undefined : pickLookOf(chrome, target))
    /**
     * R-3.14.1, R-3.14.2 An asked piece stands raised with no press: the chip beside it answers.
     */
    let still = $derived(chrome.offer.targets.get(target)?.still === true)
    let pickable = $derived(isPickable(role) && chrome.press !== undefined && !still)
    let refusable = $derived(refuses && !pickable && isRefusable(chrome, target))
    let declinable = $derived(
        pickable && chrome.decline !== undefined && declinesOf(chrome.offer, target)
    )
    let ring = $derived(own ?? ownChipRing(chrome.offer, target))
    /** R-4.1.2, R-4.7 */
    let chipAt = $derived(chip ? ownChipAt(ring ?? { height }, chipLayout(chip)) : { x: 0, y: 0 })
    let crossSide = $derived(ring?.cross ?? 1)
    let size = $derived(chip && sizeOf(chip))
    let presses = $derived.by(() => {
        if (!chip || !size) {
            return undefined
        }
        const others = chrome.pressBoxes ?? []
        const centre = { x: at.x + chipAt.x, y: at.y + chipAt.y }
        const crossAt = { x: centre.x + crossSide * declineAt(chip), y: centre.y }
        return {
            chip: pressReach(chipBox(chip, centre), size.press, others),
            cross: pressReach(crossBox(size, crossAt), size.press, others)
        }
    })
    let pressSpan = $derived.by(() => {
        const box = { x: at.x - width / 2, y: at.y - height / 2, width, height }
        const { up, down } = pressReach(box, finger ?? 0, finger ? (chrome.pressBoxes ?? []) : [])
        return { y: -up, height: up + down }
    })
    /** R-3.7.1 A space more than one step away carries its step count. */
    let far = $derived(role === 'lit' ? farOf(chrome.offer, target) : undefined)
    let countAt = $derived({
        x: width / 2 - StepCountLook.inset,
        y: StepCountLook.inset - height / 2
    })
    let reach = $derived(chrome.offer.targets.get(target)?.reach)
    let ways = $derived(chrome.offer.targets.get(target)?.ways ?? [])

    function decline() {
        chrome.decline?.(target)
    }

    function pressed() {
        chrome.press?.(target)
    }

    /**
     * The board's double tap leaves alone what shows the pointer: two quick taps are two refused
     * presses, not full screen.
     */
    const refusesPress = answers(() => chrome.refuse?.(target))

    function onKey(event: KeyboardEvent) {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            pressed()
        }
    }
</script>

{#snippet outline(stroke: string, strokeWidth: number, dash?: string, strokeOpacity?: number)}
    <rect
        x={-width / 2}
        y={-height / 2}
        {width}
        {height}
        rx={corner}
        fill="none"
        {stroke}
        stroke-width={strokeWidth}
        stroke-dasharray={dash}
        stroke-opacity={strokeOpacity}
    ></rect>
{/snippet}

{#if picks}
    <!-- The shadow and the glow stand outside the pick, so a popup set beside it is measured off
         its ring. -->
    {#if look}
        <g transform="translate({at.x} {at.y})" data-pick-under={target}>
            {#if look.raised && !piece}
                {@render outline('var(--feudum-halo)', look.ring + Halo, undefined, ShadowOpacity)}
            {/if}
            {#if look.glow}
                {@const { ink } = look.glow}
                <PickMotion {look} ringOnly={!piece}>
                    <g data-pick-glow>
                        {#each ringGlow(look) as stroke (stroke.width)}
                            {@render outline(ink, stroke.width, undefined, stroke.opacity)}
                        {/each}
                    </g>
                </PickMotion>
            {/if}
        </g>
    {/if}
    <g
        transform="translate({at.x} {at.y})"
        data-pick={target}
        data-pick-role={role}
        data-bright={bright ? true : undefined}
        data-reach={reach}
    >
        <rect x={-width / 2} y={-height / 2} {width} {height} rx={corner} fill="none" stroke="none"
        ></rect>
        {#if bright}
            {@render outline('var(--feudum-halo)', 16 + Halo)}
            {@render outline('var(--feudum-text)', 16)}
        {/if}
        {#if look}
            <g data-pick-refused={look.refused ? true : undefined}>
                <PickMotion {look} ringOnly={!piece}>
                    {@render outline(look.ink, look.ring, look.dash)}
                    {#if look.core}
                        <g data-pick-core>
                            {@render outline('var(--feudum-pick-core)', look.core)}
                        </g>
                    {/if}
                </PickMotion>
                {#if ways.length > 1 && role === 'lit'}
                    <rect
                        x={-width / 2 - SecondRingGap}
                        y={-height / 2 - SecondRingGap}
                        width={width + SecondRingGap * 2}
                        height={height + SecondRingGap * 2}
                        rx={corner + SecondRingGap}
                        fill="none"
                        stroke={look.ink}
                        stroke-width={look.ring / 2}
                        data-second-ring
                    ></rect>
                {/if}
            </g>
        {/if}
        {#if far !== undefined}
            <g
                transform="translate({countAt.x} {countAt.y})"
                role="img"
                aria-label="{far} steps"
                data-reach-count={far}
            >
                <circle
                    r={StepCountLook.radius}
                    fill="var(--feudum-halo)"
                    stroke="var(--feudum-accent)"
                    stroke-width={StepCountLook.edge}
                ></circle>
                <text
                    y="7"
                    text-anchor="middle"
                    font-size="20"
                    font-weight="700"
                    fill="var(--feudum-accent)"
                    style:font-family="var(--feudum-font-text)">{far}</text
                >
            </g>
        {/if}
        {#if pickable}
            <rect
                x={-width / 2 - past.left}
                y={pressSpan.y - past.top}
                width={width + past.left + past.right}
                height={pressSpan.height + past.top + past.bottom}
                rx={corner}
                fill="transparent"
                role="button"
                tabindex="0"
                aria-label={label}
                aria-pressed={role !== 'lit' && role !== 'open'}
                pointer-events="all"
                cursor="pointer"
                onclick={pressed}
                onkeydown={onKey}
            ></rect>
        {/if}
        {#if refusable}
            <rect
                x={-width / 2}
                y={-height / 2}
                {width}
                {height}
                rx={corner}
                fill="transparent"
                aria-hidden="true"
                cursor="pointer"
                pointer-events="all"
                data-refuse-press
                {@attach refusesPress}
            ></rect>
        {/if}
        {#if chip && drawsChip}
            <g transform="translate({chipAt.x} 0)">
                <PickChip
                    {chip}
                    y={chipAt.y}
                    press={pickable ? pressed : undefined}
                    reach={presses?.chip}
                    paint={chrome.markerPaint}
                    paintOf={chrome.paintOf}
                />
                {#if declinable}
                    <DeclineMark
                        x={crossSide * declineAt(chip)}
                        y={chipAt.y}
                        label={chip.label}
                        mirrored={crossSide < 0}
                        {size}
                        reach={presses?.cross}
                        right={ring?.crossRight}
                        press={decline}
                    />
                {/if}
            </g>
        {/if}
    </g>
{/if}

<style>
    /*
     * A press by a pointer leaves no box round what stays lit under it; the keyboard's focus shows.
     */
    [role='button']:focus:not(:focus-visible) {
        outline: none;
    }
</style>

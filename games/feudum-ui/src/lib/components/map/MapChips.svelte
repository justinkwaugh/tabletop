<script lang="ts">
    import type { BoundingBox } from '@tabletop/common'
    import type { HydratedFeudumGameState } from '@tabletop/feudum'
    import { untrack } from 'svelte'
    import type { Attachment } from 'svelte/attachments'
    import { TabNudger } from '$lib/animators/tabNudger.svelte.js'
    import { PlainChrome, isPickable, type BoardChrome } from '$lib/model/boardChrome.js'
    import { declinesOf, roleOf, type BoardTarget } from '$lib/model/boardOffer.js'
    import { chipBox, crossBox, declineAt, DeclinePress } from '$lib/model/chipPairs.js'
    import { pressReach, pressRight } from '$lib/model/chipPress.js'
    import { sizeOf } from '$lib/model/chipSize.js'
    import { targetBox } from '$lib/model/fightBoard.js'
    import { markerChips } from '$lib/model/ownChips.js'
    import { mapChips, type PlacedChip } from '$lib/model/spaceChips.js'
    import type { CostTabPlace } from '$lib/model/tabNudge.js'
    import { getBoardViewport } from './boardViewport.js'
    import DeclineMark from './DeclineMark.svelte'
    import HaulTabs from './HaulTabs.svelte'
    import PickChip from './PickChip.svelte'

    let { state, chrome = PlainChrome }: { state: HydratedFeudumGameState; chrome?: BoardChrome } =
        $props()

    function stepsAside({ target, chip }: PlacedChip): boolean {
        return chip.tone === 'cost-tab' && target === chrome.popupOver
    }

    let chips = $derived(
        [...mapChips(state, chrome.offer)].map(
            ([spaceId, placed]) =>
                [
                    spaceId,
                    placed.filter((one) => one.chip.tone !== 'haul' && !stepsAside(one))
                ] as const
        )
    )

    let onMarkers = $derived(markerChips(chrome.offer))

    function declinesHere(target: BoardTarget): boolean {
        return (
            chrome.decline !== undefined &&
            pressOf(target) !== undefined &&
            declinesOf(chrome.offer, target)
        )
    }

    /** R-3.14.1, R-3.14.2 An asked piece takes no press here: the fight's own chips answer it. */
    function pressOf(target: BoardTarget): (() => void) | undefined {
        const press = chrome.press
        const still = chrome.offer.targets.get(target)?.still
        return press && !still && isPickable(roleOf(chrome.offer, target))
            ? () => press(target)
            : undefined
    }

    const isPilfer = (target: BoardTarget) => target.startsWith('pilfer:')
    const isSameBox = (a: BoundingBox, b: BoundingBox) =>
        a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height

    function othersThan({ target, chip }: PlacedChip): readonly BoundingBox[] {
        const boxes = chrome.pressBoxes ?? []
        const own =
            chip.tone === 'cost-tab' || isPilfer(target)
                ? targetBox(state, chrome.offer, target)
                : undefined
        return own ? boxes.filter((box) => !isSameBox(box, own)) : boxes
    }

    function pressesOf(placed: PlacedChip) {
        const { chip, at } = placed
        const size = sizeOf(chip)
        const others = othersThan(placed)
        const crossOthers = isPilfer(placed.target) ? (chrome.pressBoxes ?? []) : others
        const crossAt = { x: at.x + declineAt(chip), y: at.y }
        return {
            chip: pressReach(chipBox(chip, at), size.press, others),
            cross: pressReach(crossBox(size, crossAt), size.press, crossOthers),
            right: isPilfer(placed.target)
                ? pressRight(crossBox(size, crossAt), DeclinePress.after * size.unit, crossOthers)
                : undefined
        }
    }

    function costTabsIn(placed: PlacedChip): CostTabPlace[] {
        const { target, chip, at } = placed
        const ring =
            chip.tone === 'cost-tab' && !chip.apart && targetBox(state, chrome.offer, target)
        if (!ring) {
            return []
        }
        const box = chipBox(chip, at)
        const { press } = sizeOf(chip)
        return [
            {
                target,
                box,
                press: { ...box, y: at.y - press, height: 2 * press },
                ring,
                others: othersThan(placed).filter((other) => !isSameBox(other, box))
            }
        ]
    }

    let costTabs = $derived(chips.flatMap(([, placed]) => placed.flatMap(costTabsIn)))
    const nudger = new TabNudger()
    const boardViewport = getBoardViewport()

    const keepTabsWhole: Attachment<SVGGElement> = (anchor) => {
        const tabs = costTabs
        const viewport = boardViewport()
        const shown = viewport?.contains(anchor) ? viewport : undefined
        return untrack(() => nudger.follow(shown, tabs))
    }

    function nudgeOf(target: BoardTarget): string | undefined {
        const across = nudger.of(target)
        return across === 0 ? undefined : `translate(${across} 0)`
    }
</script>

{#snippet drawnChip(placed: PlacedChip)}
    <PickChip
        chip={placed.chip}
        press={pressOf(placed.target)}
        reach={pressesOf(placed).chip}
        paint={chrome.markerPaint}
        paintOf={chrome.paintOf}
    />
{/snippet}

{#snippet drawnCross(placed: PlacedChip)}
    {@const { target, chip } = placed}
    {#if declinesHere(target)}
        <DeclineMark
            x={declineAt(chip)}
            label={chip.label}
            size={sizeOf(chip)}
            reach={pressesOf(placed).cross}
            right={pressesOf(placed).right}
            press={() => chrome.decline?.(target)}
        />
    {/if}
{/snippet}

{#snippet chipAndCross(placed: PlacedChip)}
    <g
        transform="translate({placed.at.x} {placed.at.y})"
        data-chip-of={placed.chip.apart ? undefined : placed.target}
        data-owed-of={placed.chip.apart ? placed.target : undefined}
    >
        {@render drawnChip(placed)}
        {@render drawnCross(placed)}
    </g>
{/snippet}

<g {@attach keepTabsWhole}>
    {#if chrome.offer.haul && chrome.haulTabs}
        <HaulTabs {chrome} ground={chrome.offer.haul} placer={chrome.haulTabs} />
    {/if}
    {#each chips as [spaceId, placedHere] (spaceId)}
        {#each placedHere as placed (placed.chip.apart ? `owed ${placed.target}` : placed.target)}
            <!-- The nudge's transform alone is written as the table slides: nothing is laid out
                 again. -->
            <g transform={nudgeOf(placed.target)}>{@render chipAndCross(placed)}</g>
        {/each}
    {/each}
    {#each onMarkers as placed (placed.target)}
        {@render chipAndCross(placed)}
    {/each}
</g>

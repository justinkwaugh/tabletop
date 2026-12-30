<script lang="ts">
    import type { BoundingBox } from '@tabletop/common'
    import { onDestroy, untrack } from 'svelte'
    import type { Attachment } from 'svelte/attachments'
    import type { HaulPlacer } from '$lib/animators/haulPlacer.svelte.js'
    import { isPickable, type BoardChrome } from '$lib/model/boardChrome.js'
    import { roleOf, type BoardTarget } from '$lib/model/boardOffer.js'
    import { chipBox } from '$lib/model/chipPairs.js'
    import { PressPixels } from '$lib/model/chipSize.js'
    import type { HaulCount, HaulGround } from '$lib/model/haulTabs.js'
    import { answers } from '$lib/utils/answers.js'
    import { followTable } from '$lib/utils/tableView.js'
    import { getBoardViewport } from './boardViewport.js'
    import HaulTab from './HaulTab.svelte'

    let {
        chrome,
        ground,
        placer
    }: { chrome: BoardChrome; ground: HaulGround; placer: HaulPlacer } = $props()

    const boardViewport = getBoardViewport()

    const follow: Attachment<SVGGElement> = (anchor) => {
        const now = ground
        const viewport = boardViewport()
        // A copy of the map outside the view has no table to follow.
        return viewport?.contains(anchor)
            ? untrack(() => followTable(viewport, (view) => placer.see(now, view)))
            : undefined
    }

    onDestroy(() => placer.leave())

    let stand = $derived(placer.stand)
    let tabs = $derived((stand?.tabs ?? []).filter(({ tab }) => tab.target !== chrome.popupOver))
    let counts = $derived((stand?.counts ?? []).filter(({ target }) => target !== chrome.popupOver))
    let past = $derived.by(() => {
        const seen = new Set([
            ...(stand?.tabs ?? []).map(({ tab }) => tab.target),
            ...(stand?.counts ?? []).map(({ target }) => target)
        ])
        return ground.tabs.filter(({ target }) => !seen.has(target))
    })
    let finger = $derived((PressPixels / 2) * ground.pixel)

    function pressOf(target: BoardTarget): (() => void) | undefined {
        const press = chrome.press
        return press && isPickable(roleOf(chrome.offer, target)) ? () => press(target) : undefined
    }

    function othersThan(target: BoardTarget, ring: BoundingBox): BoundingBox[] {
        return [
            ...ground.rings.filter((other) => other !== ring),
            ...(stand?.tabs ?? [])
                .filter(({ tab }) => tab.target !== target)
                .map(({ tab, at }) => chipBox(tab.chip, at))
        ]
    }
</script>

{#snippet number({ target, label, count, at, radius }: HaulCount)}
    {@const press = pressOf(target)}
    <g transform="translate({at.x} {at.y})" data-chip-of={target}>
        <g data-chip="haul-count" role="img" aria-label={label}>
            <g transform="scale({radius / 15})">
                <circle
                    r="15"
                    fill="var(--feudum-primary)"
                    stroke="var(--feudum-accent)"
                    stroke-width="2.2"
                ></circle>
                <text
                    y="7"
                    text-anchor="middle"
                    font-size="20"
                    font-weight="800"
                    fill="var(--feudum-accent)"
                    data-chip-total={count}
                    style:font-family="var(--feudum-font-number)">{count}</text
                >
            </g>
        </g>
        {#if press}
            <circle
                r={finger}
                fill="transparent"
                pointer-events="all"
                cursor="pointer"
                aria-hidden="true"
                data-chip-press
                {@attach answers(press)}
            ></circle>
        {/if}
    </g>
{/snippet}

<g {@attach follow}>
    {#each ground.tabs as { target, chip, ring } (target)}
        {@const press = chip.haul === 'farm' ? pressOf(target) : undefined}
        {@const half = ring.width / 2}
        {#if press && half < finger}
            <circle
                cx={ring.x + half}
                cy={ring.y + half}
                r={(half + finger) / 2}
                fill="none"
                stroke="transparent"
                stroke-width={finger - half}
                pointer-events="stroke"
                cursor="pointer"
                aria-hidden="true"
                {@attach answers(press)}
            ></circle>
        {/if}
    {/each}
    {#each past as { target, chip } (target)}
        <!-- Past the view it has no tab; what it brings is still told to a screen reader. -->
        <g data-chip-of={target}>
            <g data-chip="haul-past" role="img" aria-label={chip.label}></g>
        </g>
    {/each}
    {#each counts as count (count.target)}
        {@render number(count)}
    {/each}
    {#each tabs as { tab, at } (tab.target)}
        <HaulTab
            {tab}
            {at}
            press={tab.chip.haul === 'farm' ? pressOf(tab.target) : undefined}
            others={othersThan(tab.target, tab.ring)}
        />
    {/each}
</g>

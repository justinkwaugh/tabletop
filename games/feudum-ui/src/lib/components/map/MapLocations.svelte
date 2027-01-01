<script lang="ts">
    import {
        feudumGuildOf,
        type HydratedFeudumGameState,
        locationKindOf,
        type Space,
        Spaces
    } from '@tabletop/feudum'
    import { MapAsset, assetUrl } from '$lib/art/assetMap.js'
    import LocationDisc from '$lib/components/pieces/LocationDisc.svelte'
    import {
        PlainChrome,
        dimmedUnlessAny,
        isPickable,
        type BoardChrome
    } from '$lib/model/boardChrome.js'
    import { feudumTarget, roleOf, spaceTarget } from '$lib/model/boardOffer.js'
    import { collectPresses } from '$lib/model/collectChips.js'
    import type { SeatPaint } from '$lib/model/seatPaint.js'
    import { spaceLabel } from '$lib/model/cardFlows.js'
    import { DiscFrame, SpaceRingFrame, spaceGeometry } from '$lib/utils/boardGeometry.js'
    import { circleD } from '$lib/utils/veilShapes.js'
    import BoardPiece from './BoardPiece.svelte'
    import PickChrome from './PickChrome.svelte'
    import PieceVeil from './PieceVeil.svelte'

    /** R-1.2.1, R-4.1.2 The letters are printed on the map, so only our own terrain draws them. */
    let {
        state,
        paintOf,
        chrome = PlainChrome,
        spaces = Spaces
    }: {
        state: HydratedFeudumGameState
        paintOf: (playerId: string) => SeatPaint
        chrome?: BoardChrome
        spaces?: readonly Space[]
    } = $props()

    const RuledRadius = 36
    let askAgain = $derived(chrome.crossSize && collectPresses(chrome.offer, chrome.crossSize))
    let drawnLetters = $derived(!assetUrl(MapAsset))
</script>

{#each spaces as space (space.id)}
    {@const geometry = spaceGeometry(space.id)}
    {@const location = state.spaces[space.id].location}
    {@const onDisc = [spaceTarget(space.id), feudumTarget(space.id)]}
    {@const ruler = state.spaces[space.id].ruler}
    {@const dim = dimmedUnlessAny(chrome, onDisc)}
    {#if ruler}
        <g aria-hidden="true" data-ruled-ring={space.id}>
            <circle
                cx={geometry.centre.x}
                cy={geometry.centre.y}
                r={RuledRadius}
                fill="none"
                stroke="var(--feudum-map-ink)"
                stroke-width="12"
                stroke-opacity="0.75"
            ></circle>
            <circle
                cx={geometry.centre.x}
                cy={geometry.centre.y}
                r={RuledRadius}
                fill="none"
                stroke={paintOf(ruler.playerId).fill}
                stroke-width="6.5"
            ></circle>
            {#if dim}
                <PieceVeil shape={circleD(geometry.centre.x, geometry.centre.y, RuledRadius + 6)} />
            {/if}
        </g>
    {/if}
    <BoardPiece at={geometry.centre} piece="disc:{space.id}">
        <LocationDisc
            kind={locationKindOf(location)}
            guild={feudumGuildOf(location)}
            start={space.startingSpace}
            size={DiscFrame}
            x={-DiscFrame / 2}
            y={-DiscFrame / 2}
            {dim}
        />
    </BoardPiece>
    {#if drawnLetters && space.letters.length > 0}
        <text
            x={geometry.letters.x}
            y={geometry.letters.y}
            text-anchor="middle"
            font-size="16"
            font-weight="700"
            fill="var(--feudum-map-ink)"
            data-letters={space.id}>{space.letters.join('')}</text
        >
    {/if}
    {#if chrome.openSite && !onDisc.some((target) => isPickable(roleOf(chrome.offer, target)))}
        <circle
            cx={geometry.centre.x}
            cy={geometry.centre.y}
            r={SpaceRingFrame / 2}
            fill="transparent"
            role="button"
            tabindex="0"
            aria-label="What is at {spaceLabel(space.id)}"
            pointer-events="all"
            cursor="pointer"
            data-open-site={space.id}
            onclick={({ currentTarget }) => chrome.openSite?.(space.id, currentTarget)}
            onkeydown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    chrome.openSite?.(space.id, event.currentTarget)
                }
            }}
        ></circle>
    {/if}
    {#each onDisc as target (target)}
        <PickChrome
            {target}
            {chrome}
            at={geometry.centre}
            width={SpaceRingFrame}
            label={spaceLabel(space.id)}
            drawsChip={false}
            past={askAgain?.get(target)}
        />
    {/each}
{/each}

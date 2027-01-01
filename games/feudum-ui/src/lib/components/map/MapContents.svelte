<script lang="ts">
    import type { Point } from '@tabletop/common'
    import {
        type Good,
        type HydratedFeudumGameState,
        RegionTiles,
        type Space,
        type SpaceId,
        Spaces,
        tileById,
        type TileId
    } from '@tabletop/feudum'
    import { immunityOf } from '$lib/animators/boardPlan.js'
    import GoodToken from '$lib/components/pieces/GoodToken.svelte'
    import SealFace from '$lib/components/pieces/SealFace.svelte'
    import SeatToken from '$lib/components/pieces/SeatToken.svelte'
    import TileFace from '$lib/components/pieces/TileFace.svelte'
    import Enlargeable from '$lib/components/table/Enlargeable.svelte'
    import VesselToken from '$lib/components/pieces/VesselToken.svelte'
    import {
        PlainChrome,
        dimmedUnlessAny,
        isPickable,
        pickLookOf,
        pieceDimmed,
        type BoardChrome
    } from '$lib/model/boardChrome.js'
    import {
        chipOf,
        markerTarget,
        pilferTarget,
        roleOf,
        sealTarget,
        spaceTarget,
        feudumTarget,
        type BoardTarget
    } from '$lib/model/boardOffer.js'
    import { middleOf } from '$lib/model/boxes.js'
    import { spaceLabel } from '$lib/model/cardFlows.js'
    import { sizeOf } from '$lib/model/chipSize.js'
    import { abandonedVessels, goodKinds, vesselsOn } from '$lib/model/mapView.js'
    import { MarkerFrame } from '$lib/model/ownChips.js'
    import { SealRing, sealPresses } from '$lib/model/sealPress.js'
    import type { SeatPaint } from '$lib/model/seatPaint.js'
    import { PilferCorner, pilferRings } from '$lib/model/pilferChips.js'
    import {
        GoodCountOffset,
        GoodCountRadius,
        LandscapeCountOffset,
        VesselCountOffset,
        ImmunitySealShift,
        ImmunitySealSize,
        LandscapeSize,
        MarkerSize,
        PlateGood,
        VesselSize,
        plateBox,
        plateSlot,
        sealCentre,
        spaceGeometry
    } from '$lib/utils/boardGeometry.js'
    import { circleD, rectD } from '$lib/utils/veilShapes.js'
    import BoardPiece from './BoardPiece.svelte'
    import CountChip from './CountChip.svelte'
    import { getMapCopy } from './mapCopy.js'
    import PickChrome from './PickChrome.svelte'
    import PickMotion from './PickMotion.svelte'
    import PieceVeil from './PieceVeil.svelte'

    /** R-1.1, R-4.1.2, R-3.14.2 */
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

    /** R-3.7.4 */
    const takesOf = (id: SpaceId, good: Good) => [
        pilferTarget(id, 'space', good),
        pilferTarget(id, 'farm', good)
    ]

    let sealReaches = $derived(
        chrome.crossSize && sealPresses(chrome.offer, chrome.crossSize, chrome.pressBoxes ?? [])
    )

    const copy = getMapCopy()
    const PaleEdge = {
        x: -LandscapeSize / 2 - 1,
        y: -LandscapeSize / 2 - 1,
        width: LandscapeSize + 2,
        height: LandscapeSize + 2
    }
    const drawnHere = (piece: string) => copy?.glass?.inTray(piece) !== true

    const isOfTile = (target: BoardTarget) => target.split(':')[2] === 'landscape'

    function fingerOf(target: BoardTarget): number | undefined {
        const chip = chipOf(chrome.offer, target)
        return chip && sizeOf(chip).press
    }
</script>

{#snippet marker(
    spaceId: SpaceId,
    role: 'ruler' | 'subject' | 'serf',
    at: Point,
    playerId: string,
    immune: boolean
)}
    {@const target = markerTarget(spaceId, playerId, role)}
    {@const look = pickLookOf(chrome, target)}
    {@const dim = pieceDimmed(look, roleOf(chrome.offer, target))}
    {@const sealed = immune && role !== 'ruler'}
    {@const seal = sealTarget(spaceId, role)}
    {@const sealLit = sealed && isPickable(roleOf(chrome.offer, seal))}
    <BoardPiece {at} piece="marker:{spaceId}:{role}">
        <PickMotion
            {look}
            shadow={{ width: MarkerFrame, height: MarkerFrame, corner: MarkerFrame / 2 }}
        >
            <!-- R-3.14.2 -->
            {#if sealLit}
                {@render sealFace(spaceId, role, false)}
            {/if}
            {#if sealed && !sealLit}
                {@render sealFace(spaceId, role, dim)}
            {/if}
            <g data-role={role}>
                <SeatToken
                    kind="marker"
                    paint={paintOf(playerId)}
                    size={MarkerSize}
                    x={-MarkerSize / 2}
                    y={-MarkerSize / 2}
                    {dim}
                />
            </g>
        </PickMotion>
    </BoardPiece>
    <PickChrome
        {target}
        {chrome}
        {at}
        width={MarkerFrame}
        label="{role} at {spaceLabel(spaceId)}"
        drawsChip={false}
        piece
    />
    {#if sealed && chrome.offer.targets.has(seal)}
        <PickChrome
            target={seal}
            {chrome}
            at={sealCentre(at)}
            width={SealRing}
            past={sealReaches?.get(seal)}
            label="Take back the {role}'s seal at {spaceLabel(spaceId)}"
        />
    {/if}
{/snippet}

{#snippet sealFace(spaceId: SpaceId, role: 'subject' | 'serf', dim: boolean)}
    <g data-immune data-motion={copy ? undefined : immunityOf(spaceId, role)}>
        <SealFace
            faceShown={false}
            size={ImmunitySealSize}
            x={ImmunitySealShift - ImmunitySealSize / 2}
            y={MarkerSize / 2 - ImmunitySealSize / 2}
            {dim}
        />
    </g>
{/snippet}

{#snippet goodCount(good: Good, count: number, goodDim: boolean)}
    <g
        transform="translate({GoodCountOffset.x} {GoodCountOffset.y})"
        role="img"
        aria-label="{count} {good}"
        data-good-count
    >
        <circle
            r={GoodCountRadius}
            fill="var(--feudum-halo)"
            stroke="var(--feudum-accent)"
            stroke-width="1.6"
        ></circle>
        <text
            y="4.6"
            text-anchor="middle"
            font-size="13.5"
            font-weight="700"
            fill="var(--feudum-text)">{count}</text
        >
        {#if goodDim}
            <PieceVeil shape={circleD(0, 0, 10.3)} />
        {/if}
    </g>
{/snippet}

{#each spaces as { id } (id)}
    {@const space = state.spaces[id]}
    {@const geometry = spaceGeometry(id)}
    {@const pilfers = pilferRings(state, chrome.offer, id)}
    {@const lit = [spaceTarget(id), feudumTarget(id)]}
    {@const kinds = goodKinds(space.goods).filter(({ good }) => drawnHere(`good:${id}:${good}`))}
    {@const dim = dimmedUnlessAny(chrome, lit)}
    {#if space.landscape}
        {@const tileId = space.landscape.tileId}
        {@const taken = [...pilfers.keys()].filter(isOfTile)}
        {@const tileDim = dimmedUnlessAny(chrome, [...lit, ...taken])}
        <BoardPiece at={geometry.landscape} piece="landscape:{id}">
            {#if copy?.glass}
                <rect
                    {...PaleEdge}
                    rx="5"
                    fill="none"
                    stroke="var(--feudum-parchment)"
                    stroke-width="2.5"
                    data-pale-edge
                ></rect>
            {/if}
            <Enlargeable
                label="landscape tile"
                off={[...lit, ...taken].some((target) => isPickable(roleOf(chrome.offer, target)))}
                face={() => ({
                    kind: 'tile',
                    faceShown: true,
                    epoch: tileById(tileId).epoch,
                    landscape: state.tileLandscapes[tileId]
                })}
            >
                <TileFace
                    faceShown={true}
                    epoch={tileById(tileId).epoch}
                    landscape={state.tileLandscapes[tileId]}
                    size={LandscapeSize}
                    x={-LandscapeSize / 2}
                    y={-LandscapeSize / 2}
                    dim={tileDim}
                />
            </Enlargeable>
            {#if space.landscape.amount > 0 && taken.length === 0}
                <CountChip count={space.landscape.amount} {...LandscapeCountOffset} dim={tileDim} />
            {/if}
        </BoardPiece>
    {/if}
    {#if kinds.length > 0}
        {@const plate = plateBox(geometry.plate, kinds.length)}
        <g data-goods-plate={id}>
            <rect {...plate} y={plate.y + 2} rx="8" fill="var(--feudum-map-ink)" fill-opacity="0.55"
            ></rect>
            <rect
                {...plate}
                rx="8"
                fill="var(--feudum-parchment)"
                stroke="var(--feudum-ink)"
                stroke-width="2.5"
            ></rect>
            {#if dim}
                <PieceVeil shape={rectD(plate, 8)} />
            {/if}
        </g>
    {/if}
    {@const isTaken = (good: Good) => takesOf(id, good).some((target) => pilfers.has(target))}
    {#each kinds as { good, count }, slot (good)}
        {@const goodDim = dimmedUnlessAny(chrome, [...lit, ...takesOf(id, good)])}
        <BoardPiece at={plateSlot(geometry.plate, slot)} piece="good:{id}:{good}">
            <GoodToken
                {good}
                size={PlateGood.size}
                x={-PlateGood.size / 2}
                y={-PlateGood.size / 2}
                dim={goodDim}
            />
            {#if count > 1 && !isTaken(good)}
                {@render goodCount(good, count, goodDim)}
            {/if}
        </BoardPiece>
    {/each}
    {#each [...pilfers] as [target, ring] (target)}
        <!-- R-3.7.4 -->
        <PickChrome
            {target}
            {chrome}
            at={middleOf(ring)}
            width={ring.width}
            round={false}
            square={PilferCorner}
            label={chipOf(chrome.offer, target)?.label ?? 'Pilfer'}
            drawsChip={false}
            finger={fingerOf(target)}
        />
    {/each}
    <g pointer-events="none">
        {#if space.landscape && space.landscape.amount > 0 && [...pilfers.keys()].some(isOfTile)}
            <CountChip
                count={space.landscape.amount}
                x={geometry.landscape.x + LandscapeCountOffset.x}
                y={geometry.landscape.y + LandscapeCountOffset.y}
            />
        {/if}
        {#each kinds as { good, count }, slot (good)}
            {#if count > 1 && isTaken(good)}
                {@const at = plateSlot(geometry.plate, slot)}
                <g transform="translate({at.x} {at.y})">{@render goodCount(good, count, false)}</g>
            {/if}
        {/each}
    </g>
    {@const vessels = abandonedVessels(vesselsOn(state, id, chrome.offer.vesselsMoved)).filter(
        ({ vessel }) => drawnHere(`vessel:${id}:${vessel}`)
    )}
    {#each vessels as { vessel, count } (vessel)}
        <BoardPiece at={geometry.vessels[vessel]} piece="vessel:{id}:{vessel}">
            <VesselToken
                {vessel}
                size={VesselSize}
                x={-VesselSize / 2}
                y={(-VesselSize * 2) / 6}
                {dim}
            />
            {#if count > 1}
                <CountChip {count} {...VesselCountOffset} {dim} />
            {/if}
        </BoardPiece>
    {/each}
    {#if space.ruler}
        {@render marker(id, 'ruler', geometry.ruler, space.ruler.playerId, false)}
        {#if space.ruler.subject}
            {@render marker(
                id,
                'subject',
                geometry.subject,
                space.ruler.playerId,
                space.ruler.subjectImmune === true
            )}
        {/if}
    {/if}
    {#if space.serf}
        {@render marker(id, 'serf', geometry.serf, space.serf.playerId, space.serf.immune === true)}
    {/if}
{/each}

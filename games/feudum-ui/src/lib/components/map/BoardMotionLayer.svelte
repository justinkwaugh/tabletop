<script lang="ts">
    import type { Color } from '@tabletop/common'
    import type { MotionToken } from '$lib/animators/boardPlan.js'
    import type { ScoreTab as ScoreTabPlan } from '$lib/animators/scoreTabs.js'
    import DieFace from '$lib/components/pieces/DieFace.svelte'
    import { pieceTurn } from '$lib/components/guilds/pieceTurn.js'
    import GoodToken from '$lib/components/pieces/GoodToken.svelte'
    import LocationDisc from '$lib/components/pieces/LocationDisc.svelte'
    import SealFace from '$lib/components/pieces/SealFace.svelte'
    import SeatToken from '$lib/components/pieces/SeatToken.svelte'
    import TileFace from '$lib/components/pieces/TileFace.svelte'
    import VesselToken from '$lib/components/pieces/VesselToken.svelte'
    import type { SeatPaint } from '$lib/model/seatPaint.js'
    import {
        DiscFrame,
        ImmunitySealSize,
        StackCountOffset,
        VesselSize
    } from '$lib/utils/boardGeometry.js'
    import CountChip from './CountChip.svelte'
    import RouteGlyph from './RouteGlyph.svelte'
    import ScoreTab from './ScoreTab.svelte'

    let {
        tokens,
        paintOf,
        colourPaintOf
    }: {
        tokens: readonly MotionToken[]
        paintOf: (playerId: string) => SeatPaint
        colourPaintOf: (colour: Color) => SeatPaint
    } = $props()

    const GlowRadius = 43

    const turn = pieceTurn()

    const paintOfTab = ({ of }: ScoreTabPlan) =>
        'playerId' in of ? { playerId: of.playerId, paint: paintOf(of.playerId) } : of
</script>

{#each tokens as { id, face, place, scaleX } (id)}
    <g
        data-transient={id}
        data-token={face.kind}
        opacity="0"
        transform="translate({place.x} {place.y}) scale({scaleX ?? 1} 1)"
    >
        <g transform={turn() === 0 ? undefined : `rotate(${turn()})`}>
            {#if face.kind === 'good'}
                <GoodToken
                    good={face.good}
                    size={face.size}
                    x={-face.size / 2}
                    y={-face.size / 2}
                />
            {:else if face.kind === 'marker'}
                <SeatToken
                    kind="marker"
                    paint={'playerId' in face.owner
                        ? paintOf(face.owner.playerId)
                        : colourPaintOf(face.owner.colour)}
                    size={face.size}
                    x={-face.size / 2}
                    y={-face.size / 2}
                />
            {:else if face.kind === 'vessel'}
                {@const size = face.size ?? VesselSize}
                <VesselToken vessel={face.vessel} {size} x={-size / 2} y={-size / 2} />
            {:else if face.kind === 'ferry'}
                <RouteGlyph medium="ferry" x={0} y={0} />
            {:else if face.kind === 'location'}
                <LocationDisc
                    kind={face.location}
                    guild={face.guild}
                    start={face.start}
                    size={DiscFrame}
                    x={-DiscFrame / 2}
                    y={-DiscFrame / 2}
                />
            {:else if face.kind === 'seal'}
                {@const size = face.size ?? ImmunitySealSize}
                <SealFace faceShown={false} {size} x={-size / 2} y={-size / 2} />
            {:else if face.kind === 'bead'}
                <SealFace
                    faceShown={true}
                    beadValue={face.value}
                    size={face.size}
                    x={-face.size / 2}
                    y={-face.size / 2}
                />
            {:else if face.kind === 'die'}
                <DieFace number={face.number} size={face.size} />
            {:else if face.kind === 'tile'}
                <TileFace
                    faceShown={true}
                    epoch={face.epoch}
                    landscape={face.landscape}
                    size={face.size}
                    x={-face.size / 2}
                    y={-face.size / 2}
                />
            {:else if face.kind === 'tile-back'}
                <TileFace
                    faceShown={false}
                    epoch={face.epoch}
                    region={face.region}
                    size={face.size}
                    x={-face.size / 2}
                    y={-face.size / 2}
                />
                {#if face.count !== undefined}
                    <CountChip count={face.count} x={StackCountOffset.x} y={StackCountOffset.y} />
                {/if}
            {:else if face.kind === 'score'}
                {@const { step, vp, text, shape, unit, box } = face.tab}
                <ScoreTab
                    {...paintOfTab(face.tab)}
                    {step}
                    {vp}
                    {text}
                    {shape}
                    {unit}
                    width={box.width / unit}
                />
            {:else if face.kind === 'glow'}
                {#each [16, 9] as width (width)}
                    <circle
                        r={GlowRadius}
                        fill="none"
                        stroke="var(--feudum-accent)"
                        stroke-width={width}
                        stroke-opacity="0.28"
                    ></circle>
                {/each}
                <circle
                    r={GlowRadius}
                    fill="none"
                    stroke="var(--feudum-accent-light)"
                    stroke-width="4.5"
                ></circle>
            {/if}
        </g>
    </g>
{/each}

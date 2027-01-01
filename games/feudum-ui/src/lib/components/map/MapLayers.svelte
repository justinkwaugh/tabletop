<script lang="ts">
    import type { Snippet } from 'svelte'
    import type { HydratedFeudumGameState } from '@tabletop/feudum'
    import { PlainChrome, type BoardChrome } from '$lib/model/boardChrome.js'
    import type { SeatPaint } from '$lib/model/seatPaint.js'
    import MapChips from './MapChips.svelte'
    import LandscapePreview from './LandscapePreview.svelte'
    import MarkerPreviews from './MarkerPreviews.svelte'
    import MapContents from './MapContents.svelte'
    import MapGround from './MapGround.svelte'
    import MapLocations from './MapLocations.svelte'
    import MapPieces from './MapPieces.svelte'
    import MapRoutes from './MapRoutes.svelte'
    import StagedGhosts from './StagedGhosts.svelte'
    import UndoPreview from './UndoPreview.svelte'
    import WayPictures from './WayPictures.svelte'

    let {
        state,
        paintOf,
        chrome = PlainChrome,
        underVeil,
        underContents,
        underPieces,
        underChips
    }: {
        state: HydratedFeudumGameState
        paintOf: (playerId: string) => SeatPaint
        chrome?: BoardChrome
        underVeil?: Snippet
        underContents?: Snippet
        /** R-4.2.2 The vessel under a pawn on its way. */
        underPieces?: Snippet
        underChips?: Snippet
    } = $props()
</script>

<g data-layer="ground"><MapGround />{@render underVeil?.()}</g>
<g data-layer="routes"><MapRoutes {chrome} /></g>
<g data-layer="locations"><MapLocations {state} {paintOf} {chrome} /></g>
{@render underContents?.()}
<g data-layer="contents"><MapContents {state} {paintOf} {chrome} /></g>
{@render underPieces?.()}
<g data-layer="pieces"><MapPieces {state} {paintOf} {chrome} /></g>
<g data-layer="previews">
    <StagedGhosts {state} {chrome} />
    <LandscapePreview {chrome} />
    <UndoPreview {paintOf} {chrome} />
</g>
{@render underChips?.()}
<g data-layer="chips">
    <MarkerPreviews {state} {paintOf} {chrome} />
    <WayPictures {state} {chrome} />
    <MapChips {state} {chrome} />
</g>

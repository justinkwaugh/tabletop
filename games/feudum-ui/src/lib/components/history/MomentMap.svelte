<script lang="ts">
    import GuildAreas from '$lib/components/guilds/GuildAreas.svelte'
    import DimVeil from '$lib/components/map/DimVeil.svelte'
    import { setMapCopy } from '$lib/components/map/mapCopy.js'
    import MapLayers from '$lib/components/map/MapLayers.svelte'
    import StepMarkLayer from '$lib/components/map/StepMarkLayer.svelte'
    import { setTableLayers } from '$lib/components/table/tableLayersContext.js'
    import BoardFrame from '$lib/components/tracks/BoardFrame.svelte'
    import EpochSky from '$lib/components/tracks/EpochSky.svelte'
    import TrackGround from '$lib/components/tracks/TrackGround.svelte'
    import TrackLayers from '$lib/components/tracks/TrackLayers.svelte'
    import type { Moment } from '$lib/model/moments.svelte.js'
    import { momentScale, momentView } from '$lib/model/momentView.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { marksOfStep } from '$lib/model/shownMarks.js'
    import { stepBox } from '$lib/model/stepFrame.js'
    import { SpaceCentres } from '$lib/utils/boardGeometry.js'
    import { litVeil } from '$lib/utils/litVeil.js'

    let {
        moment,
        tableScale
    }: {
        moment: Moment
        /** The px of a board unit on the table at rest. */
        tableScale: number
    } = $props()

    /** In board units: a place's pieces and its goods. */
    const LitRadius = 112

    const gameSession = getGameSession()
    const { paintOf, colourOf, colourPaintOf } = gameSession
    setMapCopy({})
    setTableLayers(undefined)

    let width = $state(0)
    let height = $state(0)
    let table = $derived(moment.state)
    let marks = $derived.by(() => {
        const { told } = moment
        const pixel = 1 / momentScale({ width, height }, tableScale)
        return told && marksOfStep(told.step, told.picture.spaces, moment.state, pixel)
    })
    let places = $derived(marks?.spaces.map(({ spaceId }) => spaceId) ?? [])
    let view = $derived(
        width > 0 && height > 0
            ? momentView({ width, height }, tableScale, [
                  ...places.map(stepBox),
                  ...(marks?.left.map(({ place }) => place.box) ?? [])
              ])
            : undefined
    )
</script>

<div
    class="map"
    aria-hidden="true"
    inert
    bind:clientWidth={width}
    bind:clientHeight={height}
    data-moment-map
>
    {#if view}
        <svg
            {width}
            {height}
            viewBox="{view.x} {view.y} {view.width} {view.height}"
            pointer-events="none"
        >
            <BoardFrame />
            <MapLayers state={table} {paintOf}>
                {#snippet underVeil()}
                    <TrackGround state={table} {paintOf} {colourOf} />
                {/snippet}
                {#snippet underContents()}
                    <EpochSky state={table} />
                {/snippet}
                {#snippet underChips()}
                    <TrackLayers state={table} {paintOf} {colourOf} />
                {/snippet}
            </MapLayers>
            <GuildAreas
                state={table}
                {paintOf}
                {colourPaintOf}
                nameOf={(playerId) => gameSession.getPlayerName(playerId)}
            />
            {#if marks && places.length > 0}
                <DimVeil
                    shape={litVeil(
                        view,
                        places.map((spaceId) => SpaceCentres[spaceId]),
                        LitRadius
                    )}
                />
                {#key marks.key}
                    <StepMarkLayer {marks} {paintOf} pixel={view.width / width} />
                {/key}
            {/if}
        </svg>
    {/if}
</div>

<style>
    .map {
        min-height: 0;
        flex: 1;
        overflow: hidden;
        background: var(--feudum-board-frame);
    }
</style>

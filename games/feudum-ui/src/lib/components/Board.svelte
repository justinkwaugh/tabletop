<script lang="ts">
    import GuildAreas from '$lib/components/guilds/GuildAreas.svelte'
    import BoardMotionLayer from '$lib/components/map/BoardMotionLayer.svelte'
    import FightLayer from '$lib/components/map/FightLayer.svelte'
    import SpaceRings from '$lib/components/map/SpaceRings.svelte'
    import StageTabs from '$lib/components/map/StageTabs.svelte'
    import StepMarkLayer from '$lib/components/map/StepMarkLayer.svelte'
    import StepRingLayer from '$lib/components/map/StepRingLayer.svelte'
    import MapLayers from '$lib/components/map/MapLayers.svelte'
    import BoardFrame from '$lib/components/tracks/BoardFrame.svelte'
    import TrackGround from '$lib/components/tracks/TrackGround.svelte'
    import EpochSky from '$lib/components/tracks/EpochSky.svelte'
    import TrackLayers from '$lib/components/tracks/TrackLayers.svelte'
    import { PhoneLayout } from '$lib/model/phoneLayout.svelte.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { MapArea, TableArea } from '$lib/utils/boardGeometry.js'

    let gameSession = getGameSession()
    const phone = new PhoneLayout()
    let chrome = $derived(gameSession.boardChrome)
    let ask = $derived(gameSession.boardAsk)
    let marks = $derived(gameSession.stepMarking.shown)
    let tokens = $derived(gameSession.boardAnimator.tokens)

    const { paintOf, colourPaintOf, colourOf } = gameSession
</script>

<div class="relative flex" data-board-row>
    <svg
        class="bg-feudum-surface"
        data-board-surface
        use:gameSession.boardAnimator.attach
        use:gameSession.stepRun.attach
        pointer-events="none"
        width={TableArea.width}
        height={TableArea.height}
        viewBox="{TableArea.x} {TableArea.y} {TableArea.width} {TableArea.height}"
    >
        <BoardFrame />
        <rect
            x={MapArea.x}
            y={MapArea.y}
            width={MapArea.width}
            height={MapArea.height}
            fill="none"
            data-map-box
        ></rect>
        <MapLayers state={gameSession.gameState} {paintOf} {chrome}>
            {#snippet underVeil()}
                <TrackGround state={gameSession.gameState} {paintOf} {colourOf} />
            {/snippet}
            {#snippet underContents()}
                <!-- R-4.12 The marker is on the printed sky, so no tab or tally is under it. -->
                <EpochSky state={gameSession.gameState} {chrome} />
                <BoardMotionLayer
                    tokens={tokens.filter(({ layer }) => layer === 'under')}
                    {paintOf}
                    {colourPaintOf}
                />
            {/snippet}
            {#snippet underPieces()}
                <BoardMotionLayer
                    tokens={tokens.filter(({ layer }) => layer === 'riding')}
                    {paintOf}
                    {colourPaintOf}
                />
            {/snippet}
            {#snippet underChips()}
                <g data-layer="tracks"
                    ><TrackLayers state={gameSession.shownState} {paintOf} {colourOf} {chrome} /></g
                >
                <g data-layer="step-marks">
                    {#if marks}
                        {#key marks.key}
                            <StepMarkLayer
                                {marks}
                                {paintOf}
                                pixel={gameSession.chipSizes.told.pixel}
                            />
                        {/key}
                    {/if}
                </g>
            {/snippet}
        </MapLayers>
        <g data-layer="fight">
            {#if ask.fight || ask.starve || ask.answer}
                <FightLayer
                    fight={ask.fight}
                    place={gameSession.fightPlace}
                    starve={ask.starve}
                    answer={ask.answer}
                    answerAt={gameSession.answerPlace}
                    offer={chrome.offer}
                    size={chrome.crossSize}
                    pressBoxes={chrome.pressBoxes}
                    {paintOf}
                    markerPaint={chrome.markerPaint}
                />
            {/if}
        </g>
        <g data-layer="space-rings">
            <!-- docs/hidden-information.md: to another seat a ring is gone at once, on its way too. -->
            {#key gameSession.viewer}
                <SpaceRings
                    spaces={gameSession.readCharter?.spaces ?? []}
                    colour="var(--feudum-pick-core)"
                    reducedMotion={phone.reducedMotion}
                />
            {/key}
        </g>
        <g data-layer="guilds">
            <GuildAreas
                state={gameSession.gameState}
                {paintOf}
                {colourPaintOf}
                nameOf={(playerId) => gameSession.getPlayerName(playerId)}
                waiting={gameSession.guildPanel === undefined}
                {chrome}
                slide={gameSession.guildSlider.drawn}
            />
        </g>

        <g data-layer="motion">
            <BoardMotionLayer
                tokens={tokens.filter(({ layer }) => layer === 'over')}
                {paintOf}
                {colourPaintOf}
            />
            <StageTabs tabs={gameSession.stageTabs} seconds={gameSession.stageSeconds} {paintOf} />
            <StepRingLayer rings={gameSession.stepRings.shown} />
        </g>
    </svg>
</div>

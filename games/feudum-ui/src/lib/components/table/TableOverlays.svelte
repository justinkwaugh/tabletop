<script lang="ts">
    import MomentDialog from '$lib/components/history/MomentDialog.svelte'
    import type { BoundingBox } from '@tabletop/common'
    import { BarrelCell } from '$lib/animators/plateTallies.js'
    import GuildRead from '$lib/components/guilds/GuildRead.svelte'
    import type { PayClear } from '$lib/model/payPlace.js'
    import { PhoneLayout } from '$lib/model/phoneLayout.svelte.js'
    import type { CharterSlide } from '$lib/model/charterPlace.js'
    import type { ToRest } from '$lib/model/popupAtRest.js'
    import type { TableView } from '$lib/utils/tableView.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import BoardPopup from './BoardPopup.svelte'
    import FlightLayer from './FlightLayer.svelte'
    import OpenSeatLayer from './OpenSeatLayer.svelte'
    import ReadLayer from './ReadLayer.svelte'
    import SpaceGlass from './SpaceGlass.svelte'

    let {
        unslid,
        pay,
        strip = 0,
        rests,
        toRest,
        map,
        tableScale
    }: {
        unslid: () => Pick<BoundingBox, 'x' | 'width'> | undefined
        pay?: PayClear
        strip?: number
        rests: TableView | undefined
        toRest: () => ToRest | undefined
        map: CharterSlide
        tableScale: number
    } = $props()

    const gameSession = getGameSession()
    const layers = gameSession.layers

    const SeatSheetShare = 85

    const phone = new PhoneLayout()
    let moment = $derived(gameSession.moments.shown)

    const { paintOf, colourOf } = gameSession

    let readLayer = $state<ReadLayer>()

    export function takenBack() {
        readLayer?.takenBack()
    }

    // A press over the table never takes the focus, so the browser would still go by the keys
    // before it.
    let keys = false
</script>

<svelte:window onkeydowncapture={() => (keys = true)} onpointerdowncapture={() => (keys = false)} />

<div class="contents" data-motion-gate inert={gameSession.updatingVisibleState}>
    {#if gameSession.boardPopup}
        <BoardPopup
            popup={gameSession.boardPopup}
            covered={layers.covering || moment !== undefined}
            {unslid}
            {pay}
            {strip}
            {rests}
            {toRest}
        />
    {/if}
</div>
{#if layers.openSeatId !== undefined}
    <OpenSeatLayer
        playerId={layers.openSeatId}
        onClose={() => layers.closeSeat()}
        sheet={phone.phone ? SeatSheetShare : undefined}
    />
{/if}
<!-- The board read keeps its guild while it shrinks back, after the layer has let it go. -->
{#each layers.guildRead ? [layers.guildRead] : [] as guild (guild)}
    <GuildRead
        {guild}
        phone={phone.phone}
        sideways={phone.sideways}
        reducedMotion={phone.reducedMotion}
        onClose={() => layers.putGuildBack()}
    />
{/each}
<!-- A piece read is still drawn while it goes back, after the layer has let it go. -->
{#each layers.read ? [layers.read] : [] as read (read.opening)}
    <ReadLayer
        bind:this={readLayer}
        {read}
        {layers}
        {map}
        ladderOf={(charter, holder) => gameSession.ladderOf(charter, holder)}
        hold={phone.hold}
        reducedMotion={phone.reducedMotion}
        byKeys={() => keys}
    >
        {#snippet glass(face, at)}
            <SpaceGlass
                {face}
                {at}
                state={gameSession.gameState}
                tracks={gameSession.shownState}
                offer={gameSession.boardChrome.offer}
                {paintOf}
                {colourOf}
            />
        {/snippet}
    </ReadLayer>
{/each}
<FlightLayer
    animator={gameSession.flightAnimator}
    {paintOf}
    barrelTag={gameSession.ownPlate &&
        gameSession.plateTallies.tagOf(gameSession.ownPlate.playerId, BarrelCell)}
    landscapeTag={gameSession.plateTallies.landscapeTag}
    phone={phone.phone}
    covered={moment !== undefined}
/>
{#if moment}
    <MomentDialog {moment} {tableScale} />
{/if}

<script lang="ts">
    import { untrack } from 'svelte'
    import type { Attachment } from 'svelte/attachments'
    import { PlayerName } from '@tabletop/frontend-components'
    import BoardStage from '$lib/components/BoardStage.svelte'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import CarriedPart from './CarriedPart.svelte'
    import FactoryBoard from './FactoryBoard.svelte'
    import { CELL } from './floorShape.js'

    const session = getGameSession()
    const { works } = session
    let stage: BoardStage | undefined = $state()
    let board: FactoryBoard | undefined = $state()
    const scale = $derived(stage?.scale() ?? 1)

    // What a finger pushes along keeps its place until the finger is off, and with it the keys.
    const NOTHING = { x: 0, y: 0, width: 0, height: 0 }
    let held: ReturnType<BoardStage['view']> = $state.raw()
    const view = $derived(held ?? stage?.view() ?? NOTHING)
    const letGo = () => (held = undefined)

    // Somebody who only watches starts in a factory they did not ask for.
    const isNamed = $derived(!session.isAtHome && !session.isVisiting)

    // The view stays where the player put it, but for another factory, and for a new floor to be
    // placed, which can go anywhere round the whole of it.
    const owner = $derived(session.host.playerId)
    const seeksFloor = $derived(
        session.isAtHome && works.tool?.kind === 'expansion' && works.plan.expansion === undefined
    )
    const showOwner: Attachment = () => {
        void owner
        untrack(() => stage?.fit())
    }
    const showRoom: Attachment = () => {
        if (seeksFloor) untrack(() => stage?.fit({ animate: true }))
    }
</script>

<svelte:window onpointerup={letGo} onpointercancel={letGo} />

<div
    class="floor"
    onpointerdowncapture={() => (held = stage?.view())}
    {@attach showOwner}
    {@attach showRoom}
>
    <BoardStage
        bind:this={stage}
        controls="top-right"
        overpan="both"
        insetTop={isNamed ? 38 : 0}
        origin={board?.corner()}
    >
        <FactoryBoard bind:this={board} {scale} {view} />
    </BoardStage>
    {#if works.carried && !works.ghost}
        <CarriedPart type={works.carried.type} at={works.carried.screen} cell={CELL * scale} />
    {/if}
    {#if isNamed}
        <span class="whose hc-tag" class:lower={session.keysHang}
            ><PlayerName playerId={session.host.playerId} possessive capitalization="none" /> factory</span
        >
    {/if}
</div>

<style>
    .floor {
        position: relative;
        display: flex;
        flex: 1;
        flex-direction: column;
        min-height: 0;
    }

    .whose {
        position: absolute;
        top: 0;
        left: 0;
        max-width: calc(100% - 130px);
        overflow: hidden;
        text-overflow: ellipsis;
    }

    .lower {
        top: 34px;
    }
</style>

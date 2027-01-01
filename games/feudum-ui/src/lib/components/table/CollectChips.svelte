<script lang="ts">
    import ArcheryTarget from '$lib/components/pieces/ArcheryTarget.svelte'
    import GoodToken from '$lib/components/pieces/GoodToken.svelte'
    import ShillingToken from '$lib/components/pieces/ShillingToken.svelte'
    import WineBarrel from '$lib/components/pieces/WineBarrel.svelte'
    import { barrelWidth, type CollectGround, type CollectGroup } from '$lib/model/collectChips.js'
    import type { AskedLandscape, MineBarrel } from '$lib/model/landscapesDraft.svelte.js'
    import { isTab } from '$lib/model/askTabs.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { CrownPath } from '$lib/utils/pieceShapes.js'
    import AskStands from './AskStands.svelte'
    import CrossFace from './CrossFace.svelte'

    /** R-4.3.4, R-4.12.3 */
    let {
        ground,
        viewport,
        phone
    }: { ground: CollectGround; viewport: HTMLElement; phone: boolean } = $props()

    const gameSession = getGameSession()

    const Pieces = {
        desk: { gain: 26, crown: 14, barrel: 32, cross: 26 },
        phone: { gain: 24, crown: 14, barrel: 30, cross: 26 }
    } as const

    let size = $derived(Pieces[phone ? 'phone' : 'desk'])
    let paint = $derived(gameSession.paintOf(gameSession.myPlayerId ?? ''))
    let spaces = $derived(
        new Map((gameSession.landscapes.panel?.spaces ?? []).map((one) => [one.spaceId, one]))
    )

    const asks = (groups: readonly CollectGroup[]) =>
        groups.some(({ spaceId }) => spaces.get(spaceId)?.answer === undefined)
</script>

{#snippet gain({ resource, toPlate, paid }: AskedLandscape)}
    {#if resource === 'shillings'}
        <ShillingToken value={1} size={size.gain} />
    {:else if resource === 'targets'}
        <ArcheryTarget size={size.gain} />
    {:else}
        <GoodToken good={resource} size={size.gain} />
    {/if}
    <span class="gets" data-collect-gets>+{toPlate}</span>
    {#if paid > 0}
        <span class="toll" data-collect-toll>
            <svg viewBox="0 0 24 24" width={size.crown} height={size.crown} aria-hidden="true">
                <path d={CrownPath} fill="currentColor"></path>
            </svg>{paid}</span
        >
    {/if}
{/snippet}

{#snippet keg({ count, spent }: MineBarrel)}
    <WineBarrel {paint} size={size.barrel} dim={spent && count === 0} />
    <span class="count" data-collect-barrel>{count}</span>
{/snippet}

<AskStands
    {ground}
    {viewport}
    covered={() => gameSession.feedTable.hungIn(viewport)}
    placer={gameSession.collectTable.placer}
    {asks}
    mark={(groups) => ({ 'data-collect-stand': isTab(groups) ? 'tab' : 'box' })}
>
    {#snippet rows({ spaceId })}
        {@const space = spaces.get(spaceId)}
        {#if space?.answer}
            <!-- Pressed again on the map alone, so a second quick press here takes nothing back. -->
            <div
                class="row answered"
                role="img"
                aria-label={space.answer === 'take' ? space.takeLabel : space.leaveLabel}
                data-collect-space={spaceId}
                data-collect-answer={space.answer}
            >
                {#if space.answer === 'take'}
                    <span class="part take">{@render gain(space)}</span>
                    {#if space.barrel}
                        <span class="part barrel" style:width="{barrelWidth(ground.sizes)}px"
                            >{@render keg(space.barrel)}</span
                        >
                    {/if}
                    <span class="part cross"></span>
                {:else}
                    <span class="part take"></span>
                    <span class="part cross"><CrossFace size={size.cross} /></span>
                {/if}
            </div>
        {:else if space}
            {@const { barrel, takeLabel, leaveLabel } = space}
            <div class="row" role="group" data-collect-space={spaceId}>
                <button
                    type="button"
                    class="part take"
                    aria-label={takeLabel}
                    data-collect="take"
                    onclick={() => gameSession.pressCollect(spaceId, 'take')}
                    >{@render gain(space)}</button
                >
                {#if barrel}
                    <button
                        type="button"
                        class="part barrel"
                        style:width="{barrelWidth(ground.sizes)}px"
                        aria-label={barrel.label}
                        disabled={barrel.spent && barrel.count === 0}
                        data-collect="barrel"
                        onclick={() => gameSession.pressCollect(spaceId, 'barrel')}
                        >{@render keg(barrel)}</button
                    >
                {/if}
                <button
                    type="button"
                    class="part cross"
                    aria-label={leaveLabel}
                    data-collect="leave"
                    onclick={() => gameSession.pressCollect(spaceId, 'leave')}
                    ><CrossFace size={size.cross} /></button
                >
            </div>
        {/if}
    {/snippet}
</AskStands>

<style>
    .row {
        display: flex;
        gap: var(--gap);
        width: 100%;
        height: var(--cell);
        border-radius: 8px;
    }

    .part {
        display: flex;
        flex: none;
        align-items: center;
        justify-content: center;
        height: 100%;
        border-radius: 8px;
        font-variant-numeric: tabular-nums;
        line-height: 1;
        color: var(--feudum-accent-light);
    }

    .take {
        flex: 1;
        gap: 4px;
    }

    .barrel {
        gap: 3px;
        border-inline: 1.5px solid var(--feudum-frame);
        border-radius: 0;
    }

    .cross {
        width: var(--cell);
    }

    .gets,
    .count {
        font-size: 17px;
        font-weight: 800;
    }

    .toll {
        display: flex;
        gap: 1px;
        align-items: center;
        font-size: 12px;
        font-weight: 700;
        color: var(--feudum-text-muted);
    }

    @media (hover: hover) {
        button:not(:disabled):hover {
            background: var(--feudum-control-hover);
        }
    }
</style>

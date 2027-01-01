<script lang="ts">
    import type { WritId } from '@tabletop/feudum'
    import { tick } from 'svelte'
    import Magnifier from '$lib/components/panel/Magnifier.svelte'
    import UnderDeck from '$lib/components/pieces/UnderDeck.svelte'
    import WritFace from '$lib/components/pieces/WritFace.svelte'
    import { getTableLayers } from '$lib/components/table/tableLayersContext.js'
    import { MatTarget, RaisedOver, tabbedRow, type RaisedSize } from '$lib/model/matLayout.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { OwnHandSet, TheirWritsSet } from '$lib/model/tableLayers.svelte.js'
    import type { MatView, MatWrit } from '$lib/model/writMat.js'
    import { writsToRead } from '$lib/utils/writPiece.js'
    import { focusedIn, handFocusOn } from '$lib/utils/heldFocus.js'
    import RaisedWrit from './RaisedWrit.svelte'

    /** R-4.4.4, R-4.4-H5 */
    let {
        mat,
        hold,
        raisedSize
    }: {
        mat: MatView
        hold: 'desk' | 'upright' | 'sideways'
        raisedSize: RaisedSize
    } = $props()

    const gameSession = getGameSession()

    const EdgeRoom = 8
    const NameGap = 14
    const PictureWidth = { desk: 20, upright: 20, sideways: 15 }

    let width = $state(0)
    let nameWidth = $state(0)
    let named = $derived(mat.whose !== undefined && hold !== 'upright' ? nameWidth + NameGap : 0)
    let row = $derived(tabbedRow(mat.writs.length, width - EdgeRoom * 2 - named, hold))
    let paint = $derived(gameSession.paintOf(mat.playerId))

    let isOwn = $derived(mat.whose === undefined)
    const readable = writsToRead(getTableLayers(), () => (isOwn ? mat.writs : []))

    function isMagnified(writ: MatWrit): boolean {
        return !writ.raised && (row.tab !== 'over' || writ.press === undefined)
    }

    async function discard(tab: HTMLElement, writId: WritId) {
        const held = focusedIn(tab)
        const tabs = tab.closest('[data-writ-tabs]')
        const at = mat.writs.findIndex((one) => one.writId === writId)
        await gameSession.pressDiscardTab(mat, writId)
        await tick()
        if (held === tab) {
            const left = [...(tabs?.querySelectorAll<HTMLElement>('[data-discard-tab]') ?? [])]
            handFocusOn(held, () => left.at(Math.min(at, left.length - 1)))
        }
    }
</script>

<div
    class="tabbed {hold}"
    class:theirs={mat.whose !== undefined}
    style:--ring={mat.whose === undefined ? undefined : paint.fill}
    style:--target="{MatTarget}px"
    style:--over="{RaisedOver}px"
    style:--name-gap="{NameGap}px"
    role="group"
    aria-label={mat.whose === undefined ? 'Your writs' : `${mat.whose}'s writs`}
    data-writ-tabs
    data-mat-of={mat.playerId}
    bind:clientWidth={width}
>
    {#if mat.raised}
        <div class="rise">
            <RaisedWrit raised={mat.raised} size={raisedSize} phone={hold !== 'desk'} tabInRow />
        </div>
    {/if}
    {#if mat.whose !== undefined}
        <div class="whose" bind:offsetWidth={nameWidth} data-whose>
            <span class="dot"></span>{mat.whose}
        </div>
    {/if}
    {#if width > 0}
        <div class="row" style:gap="{row.gap}px" {@attach readable}>
            {#each mat.writs as writ (writ.writId)}
                <div class="writ {row.tab}" data-tabbed-writ={writ.writId}>
                    <div
                        class="lies"
                        style:width="{row.width}px"
                        data-mat-writ={writ.writId}
                        data-read-place
                    >
                        {#if writ.press}
                            <button
                                type="button"
                                class="face"
                                class:raised={writ.raised}
                                aria-label={writ.label}
                                aria-pressed={writ.raised}
                                onclick={() => void gameSession.pressDraftChoice(writ)}
                            >
                                <WritFace faceShown writId={writ.writId} width={row.width} />
                            </button>
                        {:else}
                            <div class="face" role="img" aria-label={writ.label}>
                                <WritFace faceShown writId={writ.writId} width={row.width} />
                            </div>
                        {/if}
                        {#if isMagnified(writ)}
                            <Magnifier
                                foot={hold !== 'desk'}
                                among={isOwn ? OwnHandSet : TheirWritsSet}
                                key={isOwn ? writ.writId : undefined}
                                label={writ.label}
                                face={() => ({
                                    kind: 'writ',
                                    faceShown: true,
                                    writId: writ.writId,
                                    holder: mat.playerId
                                })}
                            />
                        {/if}
                    </div>
                    {#if writ.discard}
                        <button
                            type="button"
                            class="tab"
                            class:leaving={writ.raised && gameSession.updatingVisibleState}
                            style:width="{row.tabWidth}px"
                            aria-label="Put {writ.label} under the deck"
                            data-discard-tab={writ.writId}
                            onclick={({ currentTarget }) =>
                                void discard(currentTarget, writ.writId)}
                        >
                            <UnderDeck width={PictureWidth[hold]} />
                        </button>
                    {/if}
                </div>
            {/each}
        </div>
    {/if}
</div>

<style>
    .tabbed {
        --ring: var(--feudum-accent);
        position: relative;
        display: flex;
        align-items: center;
        justify-content: center;
        padding-bottom: 10px;
        pointer-events: none;
    }

    .tabbed.upright {
        padding-bottom: 2px;
    }

    .row {
        display: flex;
        align-items: flex-end;
        justify-content: center;
    }

    .writ {
        --magnifier-past: 8px;
        position: relative;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 8px;
    }

    .writ.beside {
        flex-direction: row;
        gap: 3px;
        --magnifier-past: 10px;
    }

    .writ.over {
        --magnifier-past: -34px;
    }

    .lies :global([data-enlarge]) {
        pointer-events: auto;
    }

    .lies {
        position: relative;
        line-height: 0;
    }

    .lies::before {
        content: '';
        position: absolute;
        inset: 1px;
        border: 2px dashed var(--feudum-frame);
        border-radius: 6px;
        visibility: visible;
    }

    .face {
        position: relative;
        display: block;
        padding: 0;
        border: 0;
        border-radius: 6px;
        background-color: var(--feudum-surface);
        box-shadow:
            0 0 0 2.5px var(--ring),
            0 0 0 5px color-mix(in srgb, var(--ring) 35%, transparent);
        line-height: 0;
    }

    .theirs .face {
        box-shadow: 0 0 0 3px var(--ring);
    }

    button.face {
        pointer-events: auto;
    }

    .face.raised {
        background: none;
        box-shadow: none;
    }

    .face.raised > :global(*) {
        visibility: hidden;
    }

    .tab {
        position: relative;
        display: flex;
        height: var(--target);
        flex-shrink: 0;
        align-items: center;
        justify-content: center;
        padding: 0;
        border: 2px solid var(--feudum-accent);
        border-radius: 10px;
        background-color: var(--feudum-surface-raised);
        color: var(--feudum-text);
        line-height: 0;
        pointer-events: auto;
    }

    .tab.leaving {
        visibility: hidden;
    }

    .tab :global(.under-deck) {
        gap: 4px;
    }

    .writ.over .tab {
        position: absolute;
        bottom: -10px;
    }

    .rise {
        position: absolute;
        bottom: calc(100% + var(--over));
        left: 50%;
        z-index: 1;
        translate: -50% 0;
    }

    .whose {
        display: flex;
        flex-shrink: 0;
        align-items: center;
        gap: 6px;
        margin-right: var(--name-gap);
        padding: 6px 11px 6px 7px;
        border: 2px solid var(--ring);
        border-radius: 999px;
        background-color: var(--feudum-surface-raised);
        color: var(--feudum-text);
        font-size: 15px;
        font-weight: 700;
        line-height: 1;
        white-space: nowrap;
    }

    .upright .whose {
        position: absolute;
        right: 8px;
        bottom: calc(100% + 4px);
        margin: 0;
    }

    .dot {
        width: 15px;
        height: 15px;
        border: 1.5px solid rgb(255 255 255 / 75%);
        border-radius: 50%;
        background-color: var(--ring);
    }
</style>

<script lang="ts">
    import Magnifier from '$lib/components/panel/Magnifier.svelte'
    import WritFace from '$lib/components/pieces/WritFace.svelte'
    import { CornerRowHeight } from '$lib/model/viewEdges.js'
    import { MatBorder, matHeight, matRim, MatSizes } from '$lib/model/matLayout.js'
    import { PhoneLayout } from '$lib/model/phoneLayout.svelte.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { getTableLayers } from '$lib/components/table/tableLayersContext.js'
    import { OwnHandSet } from '$lib/model/tableLayers.svelte.js'
    import type { MatView } from '$lib/model/writMat.js'
    import { writsToRead } from '$lib/utils/writPiece.js'
    import RaisedWrit from './RaisedWrit.svelte'

    let {
        mat,
        rises = false,
        compact = false,
        fold
    }: {
        mat: MatView
        rises?: boolean
        compact?: boolean
        fold?: { readonly open: boolean; readonly toggle: () => void }
    } = $props()

    const gameSession = getGameSession()
    const layout = new PhoneLayout()
    const readable = writsToRead(getTableLayers(), () => mat.writs)

    let small = $derived(compact || layout.carousel)
    let size = $derived(small ? MatSizes.phone : MatSizes.desk)
    let pieces = $derived(mat.writs.length)
    let raised = $derived(layout.sideways && !rises ? undefined : mat.raised)
    let rise = $derived(layout.upright ? CornerRowHeight + 4 : 8)

    function press(action: (() => void) | undefined) {
        if (action) {
            void gameSession.pressDraftChoice({ press: action })
        }
    }
</script>

{#snippet folder(open: boolean)}
    <button
        type="button"
        class="folder"
        class:open
        aria-label={open ? 'Fold your mat' : 'Your writs'}
        aria-expanded={open}
        data-mat-fold={open ? 'open' : 'folded'}
        data-mat-writs={open ? undefined : ''}
        onclick={() => fold?.toggle()}
    >
        {#if open}
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
                <path
                    d="M10 3 L5 8 L10 13"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2.2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                ></path>
            </svg>
        {:else}
            <WritFace faceShown={false} width={size.writ} />
            <span class="count" data-mat-count>{pieces}</span>
        {/if}
    </button>
{/snippet}

{#if fold && !fold.open}
    <div
        class="mat phone"
        style:min-height="{matHeight(MatSizes.phone)}px"
        style:border-width="{MatBorder}px"
        style:padding={matRim(MatSizes.phone, MatBorder)}
        role="group"
        aria-label="Your mat"
        data-mat="folded"
        data-mat-of={mat.playerId}
    >
        {@render folder(false)}
    </div>
{:else}
    <div
        class="mat"
        class:phone={small}
        style:--writ="{size.writ}px"
        style:--gap="{size.gap}px"
        style:min-height="{matHeight(size)}px"
        style:border-width="{MatBorder}px"
        style:padding={matRim(size, MatBorder)}
        role="group"
        aria-label="Your writs"
        data-mat
        data-mat-of={mat.playerId}
    >
        <div class="writs" data-mat-writs {@attach readable}>
            {#each mat.writs as writ (writ.writId)}
                <div class="writ" class:raised={writ.raised} data-mat-writ={writ.writId}>
                    <button
                        type="button"
                        class="face"
                        aria-label={writ.label}
                        aria-pressed={writ.raised}
                        disabled={writ.press === undefined}
                        onclick={() => press(writ.press)}
                    >
                        <WritFace faceShown writId={writ.writId} width={size.writ} />
                    </button>
                    {#if !small && !writ.raised}
                        <Magnifier
                            among={OwnHandSet}
                            key={writ.writId}
                            label={writ.label}
                            face={() => ({ kind: 'writ', faceShown: true, writId: writ.writId })}
                        />
                    {/if}
                </div>
            {/each}
        </div>
        {#if fold}
            {@render folder(true)}
        {/if}
        {#if raised}
            <div class="rise" style:bottom="calc(100% + {rise}px)">
                <RaisedWrit {raised} {size} phone={layout.phone} />
            </div>
        {/if}
    </div>
{/if}

<style>
    .mat {
        position: relative;
        z-index: 31;
        display: flex;
        flex-shrink: 0;
        align-items: center;
        align-self: center;
        gap: calc(var(--gap) * 2);
        /* A plain screen draws less of its border than it is given, so the mat is given its height. */
        border: solid var(--feudum-frame);
        border-radius: 12px;
        background-color: color-mix(in srgb, var(--feudum-surface-raised) 92%, transparent);
        box-shadow: inset 0 2px 8px rgb(0 0 0 / 45%);
    }

    .mat.phone {
        border-radius: 9px;
    }

    .writs {
        display: flex;
        gap: var(--gap);
    }

    .writ {
        position: relative;
        width: var(--writ);
        border-radius: 6px;
    }

    .face {
        display: block;
        width: 100%;
        padding: 0;
        border: 0;
        border-radius: 6px;
        background: none;
        line-height: 0;
    }

    .writ.raised .face {
        outline: 2px dashed var(--feudum-frame);
        outline-offset: -2px;
    }

    .writ.raised .face :global(*) {
        visibility: hidden;
    }

    .count {
        position: absolute;
        right: -4px;
        bottom: -4px;
        min-width: 16px;
        padding: 0 3px;
        border-radius: 8px;
        background-color: var(--feudum-surface);
        color: var(--feudum-text);
        font-size: 11px;
        font-weight: 700;
        line-height: 16px;
        text-align: center;
    }

    .folder {
        position: relative;
        display: flex;
        min-width: 44px;
        min-height: 44px;
        align-items: center;
        justify-content: center;
        padding: 0;
        border: 0;
        border-radius: 6px;
        background: none;
        color: var(--feudum-text);
        line-height: 0;
    }

    .folder.open {
        align-self: stretch;
        border: 1.5px solid var(--feudum-frame);
    }

    .rise {
        position: absolute;
        right: 0;
        z-index: 2;
        pointer-events: none;
    }
</style>

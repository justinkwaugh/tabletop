<script lang="ts">
    import Magnifier from '$lib/components/panel/Magnifier.svelte'
    import WritFace from '$lib/components/pieces/WritFace.svelte'
    import { getTableLayers } from '$lib/components/table/tableLayersContext.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { OwnHandSet } from '$lib/model/tableLayers.svelte.js'
    import type { MatView } from '$lib/model/writMat.js'
    import { writsToRead } from '$lib/utils/writPiece.js'

    let {
        mat,
        width,
        gap,
        rim,
        magnified
    }: {
        mat: MatView
        width: number
        gap: number
        rim?: string
        magnified?: 'corner' | 'foot'
    } = $props()

    const gameSession = getGameSession()
    const { writRow, writToRow } = gameSession.cardGlide

    const readable = writsToRead(getTableLayers(), () => mat.writs)

    let dims = $derived(mat.raised !== undefined)
</script>

<div
    class="flat"
    style:--writ="{width}px"
    style:gap="{gap}px"
    style:padding={rim}
    role="group"
    aria-label="Your writs"
    data-flat-writs
    data-mat-writs
    {@attach writRow}
    {@attach readable}
>
    {#each mat.writs as writ (writ.writId)}
        <div class="writ" data-mat-writ={writ.writId} in:writToRow|global={writ.writId}>
            <button
                type="button"
                class="face"
                class:gap={writ.raised}
                aria-label={writ.label}
                aria-pressed={writ.raised}
                disabled={writ.press === undefined}
                onclick={() => void gameSession.pressDraftChoice(writ)}
            >
                <WritFace faceShown writId={writ.writId} {width} />
                {#if dims && !writ.raised}
                    <span class="dark" aria-hidden="true"></span>
                {/if}
            </button>
            {#if magnified && !writ.raised}
                <Magnifier
                    foot={magnified === 'foot'}
                    among={OwnHandSet}
                    key={writ.writId}
                    label={writ.label}
                    face={() => ({ kind: 'writ', faceShown: true, writId: writ.writId })}
                />
            {/if}
        </div>
    {/each}
</div>

<style>
    .flat {
        display: flex;
    }

    .writ {
        position: relative;
        width: var(--writ);
        transform-origin: 50% 100%;
    }

    .face {
        position: relative;
        display: block;
        width: 100%;
        padding: 0;
        border: 0;
        border-radius: 6px;
        background: none;
        line-height: 0;
    }

    .face.gap {
        outline: 2px dashed var(--feudum-frame);
        outline-offset: -2px;
    }

    .face.gap > :global(*) {
        visibility: hidden;
    }

    .dark {
        position: absolute;
        inset: 0;
        border-radius: 6px;
        background-color: color-mix(in srgb, var(--feudum-ink) 55%, transparent);
        pointer-events: none;
    }
</style>

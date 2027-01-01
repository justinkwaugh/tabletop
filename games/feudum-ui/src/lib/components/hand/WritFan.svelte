<script lang="ts">
    import Magnifier from '$lib/components/panel/Magnifier.svelte'
    import WritFace from '$lib/components/pieces/WritFace.svelte'
    import type { OverWrit } from '$lib/model/keepWritsDraft.svelte.js'
    import { OfferedWritsSet } from '$lib/model/tableLayers.svelte.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import {
        SnugMagnifier,
        WritsEdge,
        writsOverPlace,
        type WritsOverRoom
    } from '$lib/model/writsOverPlace.js'

    let { writs, room }: { writs: readonly OverWrit[]; room: WritsOverRoom } = $props()

    const gameSession = getGameSession()
    const { arrives, leaves } = gameSession.drawnWrits

    /** A second deal is laid out for itself while the last writs of the first still stand. */
    let laid = $derived(writs.map(({ of }) => writsOverPlace(of, room)))
    let scrolls = $derived(laid.some((place) => place.scrolls))
    let tall = $derived(Math.max(0, ...laid.map((place) => place.tall)))
</script>

{#if writs.length > 0}
    <div
        class="fan"
        class:scrolls
        style:bottom="{room.strip}px"
        style:scroll-padding-block="{WritsEdge.y}px"
        role="group"
        aria-label="Drawn writs"
        data-writ-fan
        data-view-scrolls={scrolls ? '' : undefined}
    >
        <div class="field" style:height="{tall}px">
            {#each writs as writ, index (writ.writId)}
                {@const { width, height, places, snug } = laid[index]}
                {@const { left, top, lean } = places[writ.at]}
                <div
                    class="writ"
                    class:unseen={writ.unseen}
                    inert={writ.unseen}
                    style:left="{left}px"
                    style:top="{top}px"
                    style:width="{width}px"
                    style:height="{height}px"
                    style:transform="rotate({lean}deg)"
                    style:z-index={writs.length - index}
                    style:--magnifier-foot={snug ? `${SnugMagnifier}px` : undefined}
                    data-writ-offer={writ.writId}
                    data-read-place
                    in:arrives|global={writ.writId}
                    out:leaves|global={writ.writId}
                >
                    <button
                        type="button"
                        class="face"
                        aria-label={writ.label}
                        aria-pressed={writ.picked}
                        onclick={() => void gameSession.pressWrit(writ.writId)}
                    >
                        <WritFace faceShown writId={writ.writId} {width} />
                    </button>
                    <Magnifier
                        small
                        among={writ.unseen ? undefined : OfferedWritsSet}
                        label={writ.label}
                        face={() => ({ kind: 'writ', faceShown: true, writId: writ.writId })}
                    />
                </div>
            {/each}
        </div>
    </div>
{/if}

<style>
    .fan {
        position: absolute;
        z-index: 25;
        inset: 0;
        pointer-events: none;
    }

    .fan.scrolls {
        overflow: hidden auto;
        overscroll-behavior: contain;
        pointer-events: auto;
        touch-action: pan-y;
    }

    .field {
        position: relative;
    }

    .writ {
        position: absolute;
        pointer-events: auto;
    }

    .writ.unseen {
        visibility: hidden;
    }

    .face {
        display: block;
        width: 100%;
        height: 100%;
        padding: 0;
        border: 0;
        border-radius: 6px;
        background: none;
        line-height: 0;
    }
</style>

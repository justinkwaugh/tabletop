<script lang="ts">
    import { Floater } from '@tabletop/frontend-components'
    import type { HexId } from '@tabletop/ride-the-rails'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { POPUP_GAP, aboveOrBelow, type NameTagPlace } from '$lib/utils/popupPlacement.js'
    import { NAME_TAG_ANCHOR_ID } from './PopupAnchor.svelte'

    const gameSession = getGameSession()

    const tag = $derived(gameSession.cityNameTag)

    // Where the last placement put the tag of a hex: hidden until its first, and while its hex is
    // out of the board's view.
    let placement: { hexId: HexId; place: NameTagPlace | undefined } | undefined = $state()
    const place = $derived(placement?.hexId === tag?.hexId ? placement?.place : undefined)

    function placedAt(hexId: HexId) {
        return (next: NameTagPlace | undefined) => {
            placement = { hexId, place: next }
        }
    }

    /** Half the pointer's side, in px: it stands half out of the tag towards the hex. */
    const POINTER_HALF = 5

    // The shared Floater's own box takes no press either, and lets the pointer stand out of it. The
    // tag is never read out: the city is named in text wherever it matters.
    const popoverAttributes = {
        style: 'pointer-events: none; overflow: visible;',
        'aria-hidden': 'true'
    }
</script>

<!-- Contract, Look: city name tag. In HTML outside the board's CSS zoom, so it reads the same at
     every zoom; it takes no press, so a popup button or hex under it still takes its own. -->
{#if tag}
    {#key tag.hexId}
        <Floater
            reference="#{NAME_TAG_ANCHOR_ID}"
            placement="top"
            offset={0}
            middlewares={[aboveOrBelow(POPUP_GAP, placedAt(tag.hexId))]}
            trigger="manual"
            {...popoverAttributes}
        >
            <div
                class="rtr-serif relative rounded-md border border-rtr-card-edge bg-rtr-panel px-2 py-0.5 text-[13px] leading-snug whitespace-nowrap text-rtr-ink"
                class:invisible={place === undefined}
                data-name-tag={tag.cityId}
                data-side={place?.side}
            >
                {tag.name}
                <span
                    class="absolute size-2.5 rotate-45 border-rtr-card-edge bg-rtr-panel"
                    class:border-r={place?.side !== 'below'}
                    class:border-b={place?.side !== 'below'}
                    class:border-l={place?.side === 'below'}
                    class:border-t={place?.side === 'below'}
                    style:left="{(place?.pointerX ?? 0) - POINTER_HALF}px"
                    style:top={place?.side === 'below' ? `${-POINTER_HALF - 1}px` : undefined}
                    style:bottom={place?.side === 'below' ? undefined : `${-POINTER_HALF - 1}px`}
                ></span>
            </div>
        </Floater>
    {/key}
{/if}

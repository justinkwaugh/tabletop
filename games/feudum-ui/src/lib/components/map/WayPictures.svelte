<script lang="ts">
    import type { HydratedFeudumGameState } from '@tabletop/feudum'
    import ShillingToken from '$lib/components/pieces/ShillingToken.svelte'
    import VesselToken from '$lib/components/pieces/VesselToken.svelte'
    import { PlainChrome, isPickable, type BoardChrome } from '$lib/model/boardChrome.js'
    import { roleOf, type BoardTarget } from '$lib/model/boardOffer.js'
    import { LitRouteLooks } from '$lib/model/routeLooks.js'
    import { WayPictureLook, placeWayPictures, wayPictureSize } from '$lib/model/wayPictures.js'

    let { state, chrome = PlainChrome }: { state: HydratedFeudumGameState; chrome?: BoardChrome } =
        $props()

    const { edge, ringGap, ring, halo } = WayPictureLook

    let size = $derived(wayPictureSize(chrome.offer))
    let radius = $derived(size / 2)
    let vessel = $derived(size * WayPictureLook.vessel)
    let fare = $derived(size * WayPictureLook.fare)
    let fareGap = $derived(fare / 11)
    let placed = $derived(placeWayPictures(state, chrome.offer))
    let pressable = $derived(chrome.press !== undefined)

    function press(target: BoardTarget) {
        chrome.press?.(target)
    }

    function onKey(event: KeyboardEvent, target: BoardTarget) {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            press(target)
        }
    }
</script>

{#each placed as { route, picture, at } (picture.target)}
    {@const role = roleOf(chrome.offer, picture.target)}
    {@const look = LitRouteLooks[route.medium]}
    {@const outer = picture.ring ? radius + ringGap : radius}
    <g
        transform="translate({at.x} {at.y})"
        data-pick={picture.target}
        data-pick-role={role}
        data-way-picture={route.medium}
        data-way-to={route.to}
    >
        {#if picture.ring}
            <circle r={outer} fill="none" stroke="var(--feudum-halo)" stroke-width={halo}></circle>
            <circle r={outer} fill="none" stroke={look.ink} stroke-width={ring} data-way-ring
            ></circle>
        {/if}
        <circle
            r={radius}
            fill="var(--feudum-parchment)"
            stroke={look.ink}
            stroke-width={edge}
            data-way-art={picture.art.kind}
        ></circle>
        {#if picture.art.kind === 'vessel'}
            <VesselToken
                vessel={picture.art.vessel}
                size={vessel}
                x={-vessel / 2}
                y={-vessel / 3}
            />
        {:else}
            <ShillingToken value={1} size={fare} x={fareGap - fare} y={-fare / 2} />
            <text
                x={4 * fareGap}
                y={4 * fareGap}
                font-size={fare}
                font-weight="700"
                fill="var(--feudum-ink)"
                style:font-family="var(--feudum-font-text)"
                data-fare={picture.art.count}>{picture.art.count}</text
            >
        {/if}
        {#if pressable && isPickable(role)}
            <circle
                r={outer}
                fill="transparent"
                role="button"
                tabindex="0"
                aria-label={picture.label}
                pointer-events="all"
                cursor="pointer"
                onclick={() => press(picture.target)}
                onkeydown={(event) => onKey(event, picture.target)}
            ></circle>
        {/if}
    </g>
{/each}

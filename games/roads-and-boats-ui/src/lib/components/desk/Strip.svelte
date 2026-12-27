<script lang="ts">
    import { cubicOut } from 'svelte/easing'
    import { prefersReducedMotion } from 'svelte/motion'
    import type { Attachment } from 'svelte/attachments'
    import { fly } from 'svelte/transition'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Desk from './Desk.svelte'
    import Slips from './Slips.svelte'

    // On a phone the ground lies over the lower edge of the map. It flies up from below that edge
    // when there is something to show, and back down after. From one tile to the next it stays.
    const session = getGameSession()

    const FLIGHT = 260
    const duration = $derived(prefersReducedMotion.current ? 0 : FLIGHT)
    const isUp = $derived(session.scene !== undefined)

    // What is pressed or scrolled here is not meant for the map under it.
    // Presses go on: Svelte answers them at the root.
    const OWN_EVENTS = ['mousedown', 'touchstart', 'touchmove', 'wheel'] as const
    const keepsOwnEvents: Attachment<HTMLElement> = (node) => {
        const keep = (event: Event) => event.stopPropagation()
        for (const type of OWN_EVENTS) node.addEventListener(type, keep, { passive: true })
        return () => {
            for (const type of OWN_EVENTS) node.removeEventListener(type, keep)
        }
    }
</script>

<div class="strip" {@attach keepsOwnEvents}>
    <div
        class="slips"
        style:--flight="{duration}ms"
        style:transform="translateY({-session.groundCover}px)"
        bind:clientHeight={session.slipsHeight}
    >
        <Slips />
    </div>
    {#if isUp}
        <div
            class="sheet"
            bind:clientHeight={session.groundHeight}
            transition:fly={{ y: '100%', opacity: 1, duration, easing: cubicOut }}
        >
            <Desk />
        </div>
    {/if}
</div>

<style>
    .strip,
    .slips {
        position: absolute;
        right: 0;
        bottom: 0;
        left: 0;
    }

    /* The slips lie on top of the ground, and go up and down with it. */
    .slips {
        transition: transform var(--flight) cubic-bezier(0.22, 0.61, 0.36, 1);
    }

    /* Over the map only what stands there takes a press; the sky between is the map's. */
    .sheet :global(.earth) {
        pointer-events: auto;
    }
</style>

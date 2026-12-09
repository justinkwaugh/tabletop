<svelte:options css="injected" />

<script lang="ts">
    import { mount, unmount } from 'svelte'
    import ScrollThumbs from '$lib/components/ScrollThumbs.svelte'

    /** Titles ask the document whether a popover is open, and the thumbs' must not answer. */
    function thumbsInShadowRoot(host: HTMLElement) {
        const thumbs = mount(ScrollThumbs, { target: host.attachShadow({ mode: 'open' }) })
        return () => void unmount(thumbs)
    }
</script>

<div aria-hidden="true" {@attach thumbsInShadowRoot}></div>

<style>
    /* Titles set their own scrollbar-width. The page's own scrollbar stays the browser's, and so do
       dropdowns': Firefox takes a list's scrollbar-width from its select. */
    :global(html.overlay-scrollbars body *:not(select)) {
        scrollbar-width: none !important;
    }
</style>

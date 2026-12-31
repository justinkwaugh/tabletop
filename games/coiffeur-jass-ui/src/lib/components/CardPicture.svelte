<script lang="ts">
    import type { Snippet } from 'svelte'
    import { CardArtRetries, CardArtRetryDelayMs, retriedArt } from '$lib/utils/cardImages.js'

    // A picture of the pack, filling its box. One that fails to load is asked for again a few
    // times; the fallback stands in from the first failure until the picture comes.
    let { src, fallback }: { src: string; fallback?: Snippet } = $props()

    let failure = $state({ src: '', attempt: 0 })
    let loaded = $state('')
    const failed = $derived(failure.src === src && loaded !== src)
    const attempt = $derived(failure.src === src ? failure.attempt : 0)

    function retry(missing: string) {
        const next = attempt + 1
        failure = { src: missing, attempt }
        if (next <= CardArtRetries) {
            setTimeout(() => {
                failure = { src: missing, attempt: next }
            }, CardArtRetryDelayMs * next)
        }
    }
</script>

{#if failed}
    {@render fallback?.()}
{/if}
<img
    class:failed
    src={retriedArt(src, attempt)}
    alt=""
    draggable="false"
    onload={() => (loaded = src)}
    onerror={() => retry(src)}
/>

<style>
    img {
        display: block;
        width: 100%;
        height: 100%;
        user-select: none;
    }

    .failed {
        display: none;
    }
</style>

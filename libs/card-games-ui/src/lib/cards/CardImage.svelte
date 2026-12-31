<script lang="ts">
    import { CardArtRetries, CardArtRetryDelayMs, retriedArt } from './cardArt.js'

    let { art, name, red = false }: { art: string; name: string; red?: boolean } = $props()

    let failure = $state({ art: '', attempt: 0, gaveUp: false })
    const attempt = $derived(failure.art === art ? failure.attempt : 0)
    const gaveUp = $derived(failure.art === art && failure.gaveUp)

    function retry() {
        const failed = art
        const next = attempt + 1
        if (next > CardArtRetries) {
            failure = { art: failed, attempt, gaveUp: true }
            return
        }
        setTimeout(() => {
            failure = { art: failed, attempt: next, gaveUp: false }
        }, CardArtRetryDelayMs * next)
    }
</script>

<span class="fallback" class:red aria-hidden="true">{name}</span>
{#if !gaveUp}
    <img src={retriedArt(art, attempt)} alt="" draggable="false" onerror={retry} />
{/if}

<style>
    /* Under the face, seen only while it is missing: the card's name in its index corner, where
       an overlapped card still shows it. */
    .fallback {
        position: absolute;
        top: 4%;
        left: 7%;
        color: #2b2620;
        font-size: calc(var(--card-w, 80px) * 0.24);
        font-weight: 700;
        line-height: 1;
    }

    .fallback.red {
        color: #c0392b;
    }

    img {
        position: relative;
        display: block;
        width: 100%;
        height: 100%;
        user-select: none;
    }
</style>

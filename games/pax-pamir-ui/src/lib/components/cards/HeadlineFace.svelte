<script lang="ts">
    import { cardName, type Headline } from '@tabletop/pax-pamir'
    import { vignetteArt } from '$lib/utils/art.js'
    import { HEADLINE_TEXTS } from '$lib/utils/khyberText.js'

    // A Headline on its tile: what it is called and what it does in a few words.
    let { headline }: { headline: Headline } = $props()
</script>

<span class="head">Headline</span>
<span class="picture" style:background-image="url({vignetteArt(headline)})"></span>
<span class="name">{cardName(headline)}</span>
<span class="gist">{HEADLINE_TEXTS[headline].gist}</span>

<style>
    .head {
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 3px 3px 0 0;
        background: #7c1f22;
        color: #fff;
        font-size: 12.5px;
        font-weight: 700;
        line-height: 1;
    }
    .picture {
        background-position: center;
        background-size: cover;
    }
    .name {
        align-self: center;
        padding: 0 4px;
        font-size: 13px;
        font-weight: 700;
        line-height: 0.96;
        letter-spacing: -0.01em;
        text-align: center;
        text-wrap: balance;
    }
    .gist {
        align-self: center;
        padding: 0 4px 3px;
        font-size: 12px;
        line-height: 1;
        letter-spacing: -0.02em;
        text-align: center;
        text-wrap: balance;
    }
</style>

<script lang="ts">
    import { CAPABILITY_CARDS, cardName, type Capability } from '@tabletop/pax-pamir'
    import { vignetteArt } from '$lib/utils/art.js'
    import { KIND_COLORS, KIND_NAMES } from '$lib/utils/khyberText.js'
    import Requirement from './Requirement.svelte'

    // A Capability on its tile: in the color of its kind, its name and what makes it active.
    let { capability }: { capability: Capability } = $props()
    const { kind } = $derived(CAPABILITY_CARDS[capability])
</script>

<span class="head" style:background={KIND_COLORS[kind]} title={KIND_NAMES[kind]}>Capability</span>
<span class="picture" style:background-image="url({vignetteArt(capability)})"></span>
<span class="name">{cardName(capability)}</span>
<span class="foot"><Requirement {capability} /></span>

<style>
    .head {
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 3px 3px 0 0;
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
    .foot {
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 0 4px 3px;
        font-size: 12px;
        line-height: 1;
        letter-spacing: -0.02em;
        text-align: center;
    }
</style>

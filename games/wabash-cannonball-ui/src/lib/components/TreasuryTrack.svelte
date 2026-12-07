<script lang="ts">
    import Locomotive from './Locomotive.svelte'

    // A railroad's treasury and the track it has left, as its card's band reads them: "$14 / 6"
    // and a locomotive. `slash` false drops the slash where room is short (a phone's chip). The
    // pair reads as one name: "Treasury $14, 6 track left".
    let {
        treasury,
        track,
        slash = true
    }: { treasury: number; track: number; slash?: boolean } = $props()
</script>

<span class="treasury-track" role="img" aria-label="Treasury ${treasury}, {track} track left"
    ><b>${treasury}</b>{#if slash}<span class="slash" aria-hidden="true">/</span>{/if}<span
        class="track"><b>{track}</b><Locomotive /></span
    ></span
>

<style>
    .treasury-track {
        display: inline-flex;
        gap: 6px;
        align-items: center;
        font-variant-numeric: tabular-nums;
    }

    /* Bold figures sit close; a little tracking keeps "$14" from running together. */
    b {
        letter-spacing: 0.04em;
    }

    .slash {
        font-weight: 400;
        opacity: 0.6;
    }

    /* The locomotive close to its number. */
    .track {
        display: inline-flex;
        gap: 3px;
        align-items: center;
    }
</style>

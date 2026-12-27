<script lang="ts">
    import type { Saint } from '@tabletop/antiquity'
    import { SAINT_ART } from '$lib/images/art.js'

    let { saint, size }: { saint: Saint; size: number } = $props()
</script>

<img src={SAINT_ART[saint]} width={size} height={size} alt="" />

<style>
    img {
        display: block;
        flex: none;
    }
</style>

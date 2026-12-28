<script lang="ts">
    import { isPlaceHolder, type HolderId } from '@tabletop/roads-and-boats'
    import Holder from './Holder.svelte'

    let { from, width }: { from: HolderId; width: number } = $props()
</script>

from {#if isPlaceHolder(from)}the ground{:else}<Holder holder={from} {width} />{/if}

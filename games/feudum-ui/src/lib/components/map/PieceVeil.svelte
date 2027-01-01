<script lang="ts">
    import { VeilFill } from '$lib/model/boardChrome.js'

    /**
     * A plain translucent fill: it moves with the piece and costs a phone nothing
     * (docs/phone-rendering.md).
     */
    let { shape, transform }: { shape: string; transform?: string } = $props()
</script>

<path d={shape} {transform} fill={VeilFill} data-dim-veil="piece"></path>

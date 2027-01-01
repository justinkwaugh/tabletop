<script lang="ts">
    import { VeilFill } from '$lib/model/boardChrome.js'

    /**
     * A plain translucent fill: opacity on a raster's group would cost WebKit a bitmap of the
     * group's size (docs/phone-rendering.md, Effects stay piece-sized).
     */
    let { shape }: { shape: string } = $props()
</script>

<path d={shape} fill={VeilFill} fill-rule="evenodd" pointer-events="none" data-dim-veil="ground"
></path>

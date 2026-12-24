<script lang="ts">
    // A xicalcoliuhqui, the stepped fret of the island's temple friezes, run along a band in the
    // current text colour.
    let { height = 8 }: { height?: number } = $props()

    const uid = $props.id()
    const id = `mx-fret-${uid}`
    const scale = $derived(height / 8)
</script>

<svg width="100%" {height} aria-hidden="true">
    <defs>
        <pattern
            {id}
            width="12"
            height="8"
            patternUnits="userSpaceOnUse"
            patternTransform="scale({scale})"
        >
            <path d="M0 7 H2 V6 H3 V5 H4 V4 H5 V3 H6 V2 H7 V1 H11 V6 H8 V3 H9"></path>
        </pattern>
    </defs>
    <rect width="100%" height="100%" fill="url(#{id})"></rect>
</svg>

<style>
    svg {
        display: block;
    }

    path {
        fill: none;
        stroke: currentColor;
        stroke-width: 1;
    }
</style>

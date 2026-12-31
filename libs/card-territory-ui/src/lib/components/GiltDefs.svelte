<script lang="ts">
    // What a gilt tray is painted with, by ids under `id`: its foil, its ground's tile, and the dusk
    // laid over the ground, darker to the foot.
    let {
        id,
        ground,
        wide,
        tall
    }: {
        id: string
        ground: string
        // The tile's size, in CSS pixels.
        wide: number
        tall: number
    } = $props()
</script>

<defs>
    <!-- Gilding, catching the light here and there along it. -->
    <linearGradient
        id="{id}-foil"
        gradientUnits="userSpaceOnUse"
        x1="0"
        y1="0"
        x2="150"
        y2="70"
        spreadMethod="reflect"
    >
        <stop offset="0" stop-color="#9c7838"></stop>
        <stop offset="0.45" stop-color="#d6b568"></stop>
        <stop offset="0.62" stop-color="#fbe7ae"></stop>
        <stop offset="0.78" stop-color="#c9a352"></stop>
        <stop offset="1" stop-color="#8d6a2e"></stop>
    </linearGradient>
    <pattern id="{id}-ground" width={wide} height={tall} patternUnits="userSpaceOnUse">
        <image href={ground} width={wide} height={tall}></image>
    </pattern>
    <linearGradient id="{id}-dusk" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#0a0c20" stop-opacity="0"></stop>
        <stop offset="1" stop-color="#0a0c20" stop-opacity="0.5"></stop>
    </linearGradient>
</defs>

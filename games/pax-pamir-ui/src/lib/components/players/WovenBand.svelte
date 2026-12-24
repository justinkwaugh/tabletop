<script lang="ts">
    // The woven border of a Baluch rug: a row of stepped diamonds in the owner's color.
    let { color, height = 9 }: { color: string; height?: number } = $props()

    const id = $props.id()
</script>

<svg class="band" {height} width="100%" aria-hidden="true">
    <defs>
        <pattern
            id="{id}-weave"
            width="28"
            height="12"
            patternUnits="userSpaceOnUse"
            patternTransform="scale({height / 12})"
        >
            <rect width="28" height="12" fill={color}></rect>
            <path
                d="M7 1h2v1h2v2h2v4h-2v2h-2v1h-2v-1h-2v-2h-2v-4h2v-2h2z"
                transform="translate(-1 0)"
                fill="var(--pp-night)"
            ></path>
            <path d="M6 4h2v1h1v2h-1v1h-2v-1h-1v-2h1z" fill={color}></path>
            <path d="M20 0h2v3h3v2h-3v2h3v2h-3v3h-2v-3h-3v-2h3v-2h-3v-2h3z" fill="var(--pp-night)"
            ></path>
        </pattern>
    </defs>
    <rect width="100%" height="100%" fill="url(#{id}-weave)"></rect>
</svg>

<style>
    .band {
        display: block;
    }
</style>

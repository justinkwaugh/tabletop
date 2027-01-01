<script lang="ts">
    import { LockBox, LockPaths } from '$lib/utils/pieceShapes.js'

    /** R-3.1-H1 Drawn so no font must carry it; unlabelled, the words beside it say the same. */
    let { size = 12, label }: { size?: number; label?: string } = $props()
</script>

<svg
    class="inline-block shrink-0"
    width={size}
    height={size}
    viewBox="0 0 {LockBox} {LockBox}"
    role={label ? 'img' : undefined}
    aria-label={label}
    aria-hidden={label ? undefined : 'true'}
    data-lock
>
    <path
        d={LockPaths.shackle}
        fill="none"
        stroke="currentColor"
        stroke-width="1.6"
        stroke-linecap="round"
    ></path>
    <path d={LockPaths.body} fill="currentColor"></path>
</svg>

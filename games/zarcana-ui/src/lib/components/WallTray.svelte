<script lang="ts">
    import { HandTray } from '@tabletop/card-territory-ui'
    import courses from '$lib/images/wall-courses.webp'
    import battlements from '$lib/images/wall-battlements.webp'

    // The Tower's wall, the hand lying on it: courses under battlements, the table showing between
    // them (scripts/render-tray.py). The tiles repeat from the tray's middle, where one of the gaps
    // stands.
    const TILE = 384
    // How tall the battlements' tile is, its foot under the top course.
    const BATTLEMENTS = 27
    const sizeFor = (width: number) => (width > 700 ? 1.08 : 0.82)
</script>

<HandTray>
    {#snippet children(width)}
        {@const size = sizeFor(width)}
        <div
            class="courses"
            style:top="{(BATTLEMENTS - 1) * size}px"
            style:background-image="linear-gradient(transparent, rgb(0 0 0 / 0.35)), url({courses})"
            style:background-size="100% 100%, {TILE * size}px auto"
        ></div>
        <div
            class="battlements"
            style:height="{BATTLEMENTS * size}px"
            style:background-image="url({battlements})"
            style:background-size="{TILE * size}px 100%"
        ></div>
    {/snippet}
</HandTray>

<style>
    .courses,
    .battlements {
        position: absolute;
        inset: 0 0 auto;
    }
    .courses {
        bottom: 0;
        background-position:
            0 0,
            calc(50% + 7px) 0;
    }
    .battlements {
        background-position: 50% 0;
        background-repeat: repeat-x;
    }
</style>

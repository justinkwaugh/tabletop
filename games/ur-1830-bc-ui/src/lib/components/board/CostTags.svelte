<script lang="ts">
    import { CentralShift, centredBaseline } from '$lib/utils/textBaseline.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { CostAnimator } from '$lib/animators/costAnimator.svelte.js'
    import { pieceCentre } from '$lib/utils/hexGeometry.js'

    // The price of land as it changes hands, rising from the area for a moment.
    const session = getGameSession()
    const animator = new CostAnimator(session)

    const HEIGHT = 32
    const widthOf = (text: string) => 22 + text.length * 14
</script>

<g {@attach animator.attach} pointer-events="none">
    {#each animator.tags as tag (tag.id)}
        {@const centre = pieceCentre(tag.hexId)}
        {@const width = widthOf(tag.text)}
        <g transform="translate({centre.x} {centre.y - 14})">
            <g {@attach animator.tag(tag.id)} opacity="0">
                <rect
                    x={-width / 2}
                    y={-HEIGHT / 2}
                    {width}
                    height={HEIGHT}
                    rx={HEIGHT / 2}
                    fill="#fbf6ea"
                    stroke="#2b1d12"
                    stroke-width="2"
                ></rect>
                <text
                    text-anchor="middle"
                    y={centredBaseline(1, 22, CentralShift.inter)}
                    class="cost"
                    fill={tag.paid ? '#9c2a20' : '#2f6b2c'}>{tag.text}</text
                >
            </g>
        </g>
    {/each}
</g>

<style>
    .cost {
        font-family: 'Ur Inter', sans-serif;
        font-size: 22px;
        font-weight: 800;
        font-variant-numeric: tabular-nums;
    }
</style>

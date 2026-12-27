<script lang="ts">
    import { type OwnerMark, TEMPLE_TINT } from '$lib/board/templeMarks.js'
    import type { StairLook } from '$lib/board/templeShape.js'
    import type { Box } from '$lib/board/view.js'

    let { mark, stair, fill }: { mark: OwnerMark; stair: StairLook; fill: string | undefined } =
        $props()

    const SHADE = '#1c1712'
    const GLINT = '#fbf7ee'
    const BARE_STONE = '#a19e95'
    const LEDGE_GLINT = 0.12

    const pipWall = $derived(`color-mix(in srgb, ${fill ?? BARE_STONE} 10%, ${SHADE})`)
    const pipFloor = $derived(`color-mix(in srgb, ${fill ?? BARE_STONE} 32%, ${SHADE})`)
</script>

{#snippet ellipse(box: Box, paint: string)}
    <ellipse
        cx={box.x + box.width / 2}
        cy={box.y + box.height / 2}
        rx={box.width / 2}
        ry={box.height / 2}
        fill={paint}
    ></ellipse>
{/snippet}

{#if fill !== undefined}
    <path d={mark.path} {fill} opacity={TEMPLE_TINT}></path>
    {#if stair.shade > 0}
        <path d={mark.stair} fill={SHADE} opacity={stair.shade}></path>
    {/if}
{/if}
{#each mark.shadedTiers as tier, index (index)}
    <path d={tier.face} fill={SHADE} opacity={tier.shade}></path>
{/each}
{#if mark.ledges !== ''}
    <path d={mark.ledges} fill={GLINT} opacity={LEDGE_GLINT}></path>
{/if}
{#if stair.glint > 0}
    <path d={mark.treads} fill="none" stroke={GLINT} stroke-opacity={stair.glint} stroke-width="0.5"
    ></path>
{/if}
{#each mark.pips as pip, index (index)}
    {@render ellipse(pip.hole, pipWall)}
    {@render ellipse(pip.floor, pipFloor)}
    <path d={pip.lip} fill="none" stroke={GLINT} stroke-opacity="0.8" stroke-width="0.55"></path>
{/each}

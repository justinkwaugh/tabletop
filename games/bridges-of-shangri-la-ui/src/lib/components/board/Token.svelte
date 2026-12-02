<script lang="ts">
    import type { Discipline } from '@tabletop/bridges-of-shangri-la'
    import { ScholarIcons } from '$lib/art/icons.js'
    import { TOKEN_HEIGHT, TOKEN_RADIUS, type Rank } from '$lib/board/geometry.js'
    import type { TokenTone } from '$lib/board/tokenTone.js'

    let { discipline, tone, rank }: { discipline: Discipline; tone: TokenTone; rank: Rank } =
        $props()

    const STUDENT_ICON_SCALE = 0.84
    const STUDENT_RING = { inset: 3.5, width: 3 }

    const icon = $derived(ScholarIcons[discipline])
    const iconScale = $derived(rank === 'student' ? STUDENT_ICON_SCALE : 1)
    const iconSize = $derived({ width: icon.width * iconScale, height: icon.height * iconScale })
    const side = `M${-TOKEN_RADIUS} ${-TOKEN_HEIGHT}V0A${TOKEN_RADIUS} ${TOKEN_RADIUS} 0 0 0 ${TOKEN_RADIUS} 0V${-TOKEN_HEIGHT}z`
    const foot = `M${-TOKEN_RADIUS} 0A${TOKEN_RADIUS} ${TOKEN_RADIUS} 0 0 0 ${TOKEN_RADIUS} 0`
</script>

<path d={side} fill={tone.side}></path>
<path d={foot} fill="none" stroke={tone.seam} stroke-width="1.6"></path>
<circle cy={-TOKEN_HEIGHT} r={TOKEN_RADIUS} fill={tone.face}></circle>
{#if rank === 'student'}
    <circle
        data-student-ring
        cy={-TOKEN_HEIGHT}
        r={TOKEN_RADIUS - STUDENT_RING.inset}
        fill="none"
        stroke={tone.studentRing}
        stroke-width={STUDENT_RING.width}
    ></circle>
{/if}
<image
    href={icon.url}
    x={-iconSize.width / 2}
    y={-TOKEN_HEIGHT - iconSize.height / 2}
    width={iconSize.width}
    height={iconSize.height}
></image>

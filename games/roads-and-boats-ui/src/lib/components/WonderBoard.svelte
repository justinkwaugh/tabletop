<script lang="ts">
    import { WONDER_ROWS, rowOfBrick } from '@tabletop/roads-and-boats'
    import { wonderArt } from '$lib/images/art.js'
    import { brickKey } from '$lib/animators/boardChange.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import ClockFace from './ui/ClockFace.svelte'

    const session = getGameSession()
    const { map, animator } = session

    // Where the printed board has its bricks and its places at the temple.
    const ROW_Y = [1234, 1162, 1089, 1017, 945, 872, 799, 725, 652, 579, 507, 435, 362, 290, 217]
    const BRICK_X: Record<number, readonly number[]> = {
        4: [428, 573, 720, 868],
        5: [356, 502, 646, 791, 937],
        6: [293, 438, 583, 728, 873, 1018],
        7: [223, 368, 513, 657, 802, 946, 1091]
    }
    const TEMPLE_X = [945, 800, 656, 511, 366, 222]
    const [WIDTH, HEIGHT] = [132, 60]

    const spots = WONDER_ROWS.flatMap((size, row) =>
        BRICK_X[size].map((x) => ({ x: x - WIDTH / 2, y: ROW_Y[row] - HEIGHT / 2 }))
    )
    // As much of the board as its place has room for, around the row that is being laid.
    const [LEFT, TOP, WIDE, TALL] = [70, 30, 1160, 1262]
    let width = $state(0)
    let height = $state(0)
    const seen = $derived.by(() => {
        const tall = width > 0 && height > 0 ? Math.min(TALL, (WIDE * height) / width) : TALL
        const top = Math.max(TOP, Math.min(TOP + TALL - tall, ROW_Y[rowNow] - tall * 0.42))
        return `${LEFT} ${top.toFixed(0)} ${WIDE} ${tall.toFixed(0)}`
    })

    const { wonder, temple } = $derived(map.pieces)
    const bricks = $derived(wonder.map((playerId, index) => ({ ...spots[index], playerId, index })))
    const next = $derived(map.pieces.result ? undefined : spots.at(wonder.length))
    const rowNow = $derived(rowOfBrick(wonder.length))
    const planned = $derived(session.isViewingHistory ? 0 : session.wonder.planned.length)
    const label = $derived.by(() => {
        const rows = wonder.length === 0 ? 0 : rowOfBrick(wonder.length - 1) + 1
        const counted = (count: number, one: string) => `${count} ${count === 1 ? one : `${one}s`}`
        const board = `The wonder: ${counted(wonder.length, 'brick')}, ${counted(rows, 'row')}`
        return planned === 0 ? board : `${board}, ${planned} still to come`
    })
</script>

<div class="room" bind:clientWidth={width} bind:clientHeight={height}>
    <svg viewBox={seen} role="img" aria-label={label}>
        <image href={wonderArt} x={LEFT} y={TOP} width={WIDE} height={TALL}></image>
        {#each bricks as { x, y, playerId, index } (index)}
            <g {@attach animator.piece(brickKey(index))}>
                <rect class="shadow" x={x + 5} y={y + 6} width={WIDTH} height={HEIGHT} rx="8"
                ></rect>
                <rect
                    class="brick"
                    {x}
                    {y}
                    width={WIDTH}
                    height={HEIGHT}
                    rx="8"
                    style:fill={playerId ? session.colorOf(playerId) : '#efe9dc'}
                ></rect>
                <path
                    class="grain"
                    d="M{x + 13} {y + 15}h{WIDTH - 26}M{x + 13} {y + 45}h{WIDTH - 26}"
                ></path>
                {#if index >= wonder.length - planned}
                    <g transform="translate({x + WIDTH / 2} {y + HEIGHT / 2}) scale(2.35)">
                        <ClockFace />
                    </g>
                {/if}
            </g>
        {/each}
        {#if next && !animator.presenting}
            <rect
                class="next"
                class:mine={session.wonder.open}
                x={next.x}
                y={next.y}
                width={WIDTH}
                height={HEIGHT}
                rx="8"
                style:--fill={session.colorOf(session.me?.playerId)}
            ></rect>
        {/if}
        {#each temple as playerId, index (playerId)}
            {@const x = TEMPLE_X[index]}
            <circle class="disc" cx={x} cy="104" r="47" style:fill={session.colorOf(playerId)}
            ></circle>
            <path
                d="M{x - 15} 129q2 -23 15 -23t15 23zM{x} 72a13 13 0 1 1 -.1 0"
                style:fill={session.inkOn(playerId)}
            ></path>
        {/each}
    </svg>
</div>

<style>
    .room {
        width: 100%;
        height: 100%;
        min-height: 60px;
    }

    svg {
        display: block;
        width: 100%;
        height: 100%;
    }

    .shadow {
        fill: #1d1713;
        fill-opacity: 0.6;
    }

    .brick,
    .disc {
        stroke: #1d1713;
        stroke-width: 5;
    }

    .grain {
        fill: none;
        stroke: #1d1713;
        stroke-opacity: 0.32;
        stroke-width: 4;
    }

    .next {
        fill: none;
        stroke: #fff;
        stroke-width: 9;
    }

    .mine {
        fill: var(--fill);
    }
</style>

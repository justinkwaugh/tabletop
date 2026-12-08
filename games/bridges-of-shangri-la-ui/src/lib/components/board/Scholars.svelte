<script lang="ts">
    import type { Discipline } from '@tabletop/bridges-of-shangri-la'
    import { STUDENT_RISE, TOKEN_HEIGHT, TOKEN_RADIUS } from '$lib/board/geometry.js'
    import { overlapOfDiscs } from '$lib/board/overlapOfDiscs.js'
    import type { TokenTone } from '$lib/board/tokenTone.js'
    import Token from './Token.svelte'

    let {
        discipline,
        tone,
        student = false,
        studentKey,
        shadow = true
    }: {
        discipline: Discipline
        tone: TokenTone
        student?: boolean
        studentKey?: string
        shadow?: boolean
    } = $props()

    const CAST_DROP = 5
    const cast = overlapOfDiscs(-TOKEN_HEIGHT, -STUDENT_RISE + CAST_DROP, TOKEN_RADIUS)
</script>

{#if shadow}
    <circle cx="4" cy="5" r={TOKEN_RADIUS + 1} class="shadow"></circle>
{/if}
<Token {discipline} {tone} rank="master" />
{#if student}
    <path class="cast" d={cast}></path>
    <g transform="translate(0 {-STUDENT_RISE})">
        <g data-student={studentKey}><Token {discipline} {tone} rank="student" /></g>
    </g>
{/if}

<style>
    .cast {
        fill: rgb(10 6 20 / 0.42);
    }

    .shadow {
        fill: rgb(24 12 34 / 0.38);
    }
</style>

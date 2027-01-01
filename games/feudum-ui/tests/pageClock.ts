import type { Page } from '@playwright/test'

/** In ms: one frame, and longer than any one Action plays. */
const Frame = 16
const Plays = 2500

/** What moves on it goes on as `page.clock.runFor` runs it. */
export async function stopTheClock({ clock }: Page): Promise<void> {
    await clock.install()
    await clock.pauseAt(new Date(Date.now() + 1000))
}

/** `late`: each frame that much after the last, as on a slow phone. */
export async function frameByFrame(
    page: Page,
    act: () => Promise<void>,
    late?: number
): Promise<void> {
    await stopTheClock(page)
    let done = false
    const frames = async () => {
        // A press takes as long as the machine lets it: what it sets moving has all its frames
        // after.
        for (let played = 0; played < Plays; played = done ? played + (late ?? Frame) : 0) {
            await (late ? page.clock.fastForward(late) : page.clock.runFor(Frame))
        }
        await page.clock.resume()
    }
    const acts = async () => {
        try {
            await act()
        } finally {
            done = true
        }
    }
    await Promise.all([acts(), frames()])
}

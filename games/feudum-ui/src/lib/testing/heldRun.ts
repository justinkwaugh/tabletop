import { assertExists } from '@tabletop/common'
import { AnimationContext } from '@tabletop/frontend-components'
import { vi } from 'vitest'

/**
 * A machine that stalls can then neither end the motion early nor stretch a frame of it. The next
 * test's runs on its own clock once its mocks are restored.
 */
export function holdNextRun() {
    let run: AnimationContext['actionTimeline'] | undefined
    vi.spyOn(AnimationContext.prototype, 'play').mockImplementationOnce(function (
        this: AnimationContext
    ) {
        run = this.actionTimeline.pause()
        return Promise.resolve()
    })
    return {
        moveTo(seconds: number) {
            assertExists(run, 'A motion has set out')
            run.time(seconds)
        }
    }
}

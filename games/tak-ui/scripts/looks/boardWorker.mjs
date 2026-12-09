import { parentPort } from 'node:worker_threads'
import { renderBoard } from './boardLight.mjs'

// Renders one band of rows of one board image.
parentPort.on('message', (task) => {
    const whole = renderBoard(task.size, {
        tilt: task.tilt,
        scale: task.scale,
        vertical: task.vertical,
        angle: task.angle,
        margin: task.margin,
        distance: task.distance,
        shadow: task.shadow,
        rows: [0, 0]
    })
    const rowsPerBand = Math.ceil(whole.height / task.bands)
    const rowStart = Math.min(whole.height, task.band * rowsPerBand)
    const rowEnd = Math.min(whole.height, rowStart + rowsPerBand)
    const band = renderBoard(task.size, {
        tilt: task.tilt,
        scale: task.scale,
        vertical: task.vertical,
        angle: task.angle,
        margin: task.margin,
        distance: task.distance,
        shadow: task.shadow,
        rows: [rowStart, rowEnd]
    })
    parentPort.postMessage({ ...band, rowStart })
})

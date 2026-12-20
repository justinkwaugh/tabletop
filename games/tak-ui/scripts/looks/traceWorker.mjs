import { parentPort } from 'node:worker_threads'
import { renderPiece } from './pieceLight.mjs'

parentPort.on('message', (job) => {
    const image = renderPiece(job.spec, {
        tilt: job.tilt,
        scale: job.scale,
        rotation: job.angle,
        seed: job.seed,
        supersample: 3
    })
    parentPort.postMessage(image)
})

// Проба зверя отдельно от игры: node tools/shot.ts --page beast.html. Файл ведёт тот, кто делает зверя.
import { frame } from './layout.ts'
import { Stage } from './stage.ts'

declare global { interface Window { ready?: boolean } }
const stage = new Stage(document.querySelector<HTMLCanvasElement>('#scene')!, { background: '#d2765a', sun: { position: [-6, 12, 8] } })
stage.onResize(() => frame(stage.camera))
stage.invalidate()
window.ready = true

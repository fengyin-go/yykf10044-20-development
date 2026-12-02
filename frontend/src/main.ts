import { createApp } from 'vue'

import App from './App.vue'
import router from './router'
import { installPickupRuntime } from './pickup/runtime'
import { pickupState } from './pickup/store'
import * as pickupActions from './pickup/actions'
import './styles/global.css'

installPickupRuntime()

const app = createApp(App)
app.use(router)
app.mount('#app')

// 便于验收脚本/控制台检查同号取水领域状态与动作（只读快照 + 动作集合）。
if (typeof window !== 'undefined') {
  ;(window as unknown as { __nurseryPickup?: unknown }).__nurseryPickup = {
    state: pickupState,
    actions: pickupActions,
  }
}

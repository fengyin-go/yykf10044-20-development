import { syncCentral } from './actions'
import { installPickupCrossTabSync, netState } from './store'

let installed = false

/**
 * 应用启动时安装一次：
 * - 浏览器 online/offline 事件同步网络状态（Playwright context.setOffline 也会触发）；
 * - 跨标签页 storage 同步（主管台另一页提交撤销，手机旧页即时可见冲突）；
 * - 恢复联网后自动执行一次中心核对，受理待处理撤销并对账离线记录。
 */
export function installPickupRuntime(): void {
  if (installed || typeof window === 'undefined') return
  installed = true

  window.addEventListener('online', () => {
    netState.browserOnline = true
    void syncCentral()
  })
  window.addEventListener('offline', () => {
    netState.browserOnline = false
  })
  window.addEventListener('pickup-reconnect', () => {
    void syncCentral()
  })

  installPickupCrossTabSync()
}

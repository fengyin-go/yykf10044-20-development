import { computed, reactive } from 'vue'

import { listRows, saveRows } from '@/data/local-store'
import { buildSeedState } from './seed'
import {
  PICKUP_NET_KEY,
  PICKUP_STORAGE_KEY,
  type PickupState,
} from './model'

/** 读取/播种同号取水领域状态。 */
function loadState(): PickupState {
  const fallback = buildSeedState()
  if (typeof window === 'undefined' || !window.localStorage) return fallback
  const raw = window.localStorage.getItem(PICKUP_STORAGE_KEY)
  if (!raw) {
    window.localStorage.setItem(PICKUP_STORAGE_KEY, JSON.stringify(fallback))
    return fallback
  }
  try {
    const parsed = JSON.parse(raw) as PickupState
    // 简单版本兜底：缺字段时用种子补齐，避免旧结构崩溃。
    return { ...fallback, ...parsed }
  } catch {
    window.localStorage.setItem(PICKUP_STORAGE_KEY, JSON.stringify(fallback))
    return fallback
  }
}

/** 全局唯一的响应式领域状态（两个页面共享同一单例）。 */
export const pickupState = reactive<PickupState>(loadState())

export function persistPickup(): void {
  if (typeof window === 'undefined' || !window.localStorage) return
  window.localStorage.setItem(PICKUP_STORAGE_KEY, JSON.stringify(pickupState))
}

/** 在一次变更后落盘并通知同标签页内其他订阅者（跨标签页由 storage 事件处理）。 */
export function commitPickup(mutate: (draft: PickupState) => void): void {
  mutate(pickupState)
  persistPickup()
  window.dispatchEvent(new CustomEvent('pickup-updated'))
}

/** 用其他标签页写入的最新状态整体替换（保留响应式代理）。 */
export function replacePickupState(next: PickupState): void {
  const target = pickupState as unknown as Record<string, unknown>
  const source = next as unknown as Record<string, unknown>
  const seed = buildSeedState() as unknown as Record<string, unknown>
  for (const key of Object.keys(target)) {
    if (!(key in source)) target[key] = seed[key]
  }
  for (const key of Object.keys(source)) {
    target[key] = source[key]
  }
}

export function resetPickupState(): PickupState {
  const fresh = buildSeedState()
  replacePickupState(fresh)
  persistPickup()
  window.dispatchEvent(new CustomEvent('pickup-updated'))
  // 同时清掉本功能写入浇水日志模块的记录，保证剧本可重复。
  removePickupWaterRows()
  return fresh
}

/** 删除由同号取水流程写入既有 water 模块的行（登记编号前缀 WATE-PK-）。 */
export function removePickupWaterRows(): void {
  const water = listRows('water')
  const kept = water.filter((row) => !String(row['登记编号'] ?? '').startsWith('WATE-PK-'))
  if (kept.length !== water.length) {
    saveRows('water', kept)
    window.dispatchEvent(new CustomEvent('entries-updated'))
  }
}

// ---------------------------------------------------------------------------
// 网络状态：优先使用浏览器/Playwright 的 online/offline，再叠加页面内手动模拟开关。
// ---------------------------------------------------------------------------

function readManualOffline(): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false
  return window.localStorage.getItem(PICKUP_NET_KEY) === 'offline'
}

export const netState = reactive({
  browserOnline: typeof navigator === 'undefined' ? true : navigator.onLine,
  manualOffline: readManualOffline(),
})

export const isOnline = computed(() => netState.browserOnline && !netState.manualOffline)

export function setManualOffline(offline: boolean): void {
  netState.manualOffline = offline
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.setItem(PICKUP_NET_KEY, offline ? 'offline' : 'online')
  }
}

export function describeNet(): string {
  if (!netState.browserOnline) return '离线（系统网络已断开 / 无信号区）'
  if (netState.manualOffline) return '离线（手机端手动模拟断网）'
  return '在线'
}

/** 跨标签页同步：主管台在另一页/另一标签提交后，手机页能立刻看到冲突状态。 */
export function installPickupCrossTabSync(onRemoteChange?: () => void): void {
  if (typeof window === 'undefined') return
  window.addEventListener('storage', (event) => {
    if (event.key === PICKUP_STORAGE_KEY && event.newValue) {
      try {
        replacePickupState(JSON.parse(event.newValue) as PickupState)
        window.dispatchEvent(new CustomEvent('pickup-updated'))
        onRemoteChange?.()
      } catch {
        /* 忽略损坏的跨页数据 */
      }
    }
    if (event.key === 'nursery-marker:entries') {
      window.dispatchEvent(new CustomEvent('entries-updated'))
      onRemoteChange?.()
    }
  })
  window.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      // 回到页面时尝试以存储中的最新状态为准（同浏览器多标签场景）。
      const raw = window.localStorage.getItem(PICKUP_STORAGE_KEY)
      if (raw) {
        try {
          replacePickupState(JSON.parse(raw) as PickupState)
        } catch {
          /* ignore */
        }
      }
      window.dispatchEvent(new CustomEvent('pickup-updated'))
      onRemoteChange?.()
    }
  })
}

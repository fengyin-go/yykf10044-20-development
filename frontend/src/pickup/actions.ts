import { runAction } from '@/api/local-service'
import { listRows, saveRows } from '@/data/local-store'
import type { EntryRow } from '@/data/types'

import {
  buildClaim,
  buildHandoverText,
  ensureSameZone,
  findTask,
  findZone,
  reconcileOnConnect,
  settleGuard,
  taskQualification,
} from './engine'
import {
  OPERATOR_SUPERVISOR,
  OPERATOR_TECH,
  fmtDateTime,
  genId,
  nowIso,
  type ActionOutcome,
  type PickupEvent,
  type WaterBinding,
} from './model'
import { commitPickup, isOnline, pickupState, resetPickupState, setManualOffline } from './store'

function addEvent(
  state: typeof pickupState,
  text: string,
  tone: PickupEvent['tone'],
  page: PickupEvent['page'],
  actor: string = OPERATOR_TECH,
  at: string = nowIso(),
): void {
  state.events.unshift({ id: genId('EVT'), at, actor, page, tone, text })
  if (state.events.length > 80) state.events.length = 80
}

/** 重新把浇水日志行的核准状态镜像到取水绑定（支持在 /water 页核准后回到本页）。 */
export function reconcileWaterBindings(): void {
  const waterRows = listRows('water')
  let changed = false
  for (const binding of pickupState.bindings) {
    const row = waterRows.find((r) => Number(r.id) === binding.waterEntryId)
    if (!row) continue
    if (binding.waterStatus !== row.status) {
      binding.waterStatus = String(row.status)
      changed = true
      if (row.status === '已确认' && !binding.approvedAt) {
        binding.approvedAt = nowIso()
      }
    }
    if (row.status === '已确认' && !binding.approvedAt) {
      binding.approvedAt = nowIso()
      changed = true
    }
  }
  if (changed) {
    persistOnly()
  }
  // 任务状态随核准推进。
  for (const binding of pickupState.bindings) {
    const task = findTask(pickupState, binding.taskId)
    if (!task) continue
    if (binding.waterStatus === '已确认' && task.status === '已浇待核准') {
      task.status = '已核准'
      changed = true
    }
  }
  if (changed) persistOnly()
}

function persistOnly(): void {
  // 复用 store 的落盘：commitPickup 会再触发一次变更回调，这里直接写 localStorage。
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.setItem('nursery-marker:pickup-v1', JSON.stringify(pickupState))
  }
}

// ---------------------------------------------------------------------------
// 剧本重置 / 网络
// ---------------------------------------------------------------------------

export function resetScenario(): ActionOutcome {
  resetPickupState()
  setManualOffline(false)
  return { ok: true, message: '剧本已重置为初始状态：东区旧 07 已停用待办、资格已发出；西区新 07 待启用。' }
}

export function setNetworkMode(offline: boolean): ActionOutcome {
  setManualOffline(offline)
  return {
    ok: true,
    message: offline ? '已切换到离线（模拟无信号）：后续领用按离线结果处理并标注核对时间。' : '已恢复联网：可执行联网核对受理结果。',
  }
}

// ---------------------------------------------------------------------------
// 分区启用（主管另一页）
// ---------------------------------------------------------------------------

export function enableZone(zoneId: string, actor: string = OPERATOR_SUPERVISOR): ActionOutcome {
  const zone = findZone(pickupState, zoneId)
  if (!zone) return { ok: false, message: `找不到分区 ${zoneId}` }
  if (zone.status === '启用') return { ok: true, message: `${zone.name} 已处于启用状态。` }
  if (zone.status === '已停用') return { ok: false, message: `${zone.name} 已停用，不能重复启用；如需重新编号请走新分区建档。` }

  let outcome: ActionOutcome = { ok: true, message: '' }
  commitPickup((draft) => {
    const target = draft.zones.find((z) => z.id === zoneId)!
    target.status = '启用'
    target.enabledAt = nowIso()
    // 确保今日新任务存在（种子中可能已预建）。
    const exists = draft.tasks.some((t) => t.zoneId === target.id && t.source === '今日新任务')
    if (!exists) {
      draft.tasks.push({
        id: `TASK-${target.id}-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}`,
        businessNo: `NEW-${target.region === '东区' ? 'E' : 'W'}${target.code}-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}`,
        title: `${target.region}新 ${target.code} 分区今日灌溉任务`,
        zoneId: target.id,
        region: target.region,
        zoneCode: target.code,
        generation: target.generation,
        taskDate: new Date().toISOString().slice(0, 10),
        planLiters: 800,
        assignee: OPERATOR_TECH,
        source: '今日新任务',
        status: '待浇',
        todoSynced: false,
        createdAt: nowIso(),
        note: '启用同号新分区后生成的今日任务，与历史旧号任务严格隔离。',
      })
    }
    addEvent(draft, `主管从主管台启用${target.name}（${target.id}），同号新分区开始承接今日任务。`, 'ok', '主管台', actor)
    outcome = { ok: true, message: `已启用${target.name}，今日新任务可在手机端「今日新任务」中检索。` }
  })
  return outcome
}

// ---------------------------------------------------------------------------
// 选区凭条
// ---------------------------------------------------------------------------

export function ensureSlip(taskId: string): ActionOutcome & { slipNo?: string } {
  const task = findTask(pickupState, taskId)
  if (!task) return { ok: false, message: `找不到任务 ${taskId}` }
  const zone = findZone(pickupState, task.zoneId)
  if (!zone) return { ok: false, message: `任务绑定的分区身份 ${task.zoneId} 不存在` }
  const existing = pickupState.slips.find((s) => s.taskId === taskId)
  if (existing) return { ok: true, slipNo: existing.no, message: `凭条 ${existing.no} 已出示。` }

  const no = `SLIP-${task.region === '东区' ? 'EAST' : 'WEST'}${task.zoneCode}-${task.taskDate.replace(/-/g, '')}-${genId('S').slice(-4).toUpperCase()}`
  const twin = pickupState.zones.find(
    (z) => z.code === task.zoneCode && z.region !== task.region,
  )
  const notice = `本凭条仅绑定${task.region}${task.generation === 'old' ? '旧' : '新'} ${task.zoneCode}（${zone.id}）；` +
    (twin
      ? `另一片区同号 ${task.zoneCode}（${twin.region}${twin.generation === 'new' ? '新' : '旧'}号，${twin.id}）身份不同，持本条跨区办理一律按越权拒绝。`
      : '同号分区若在其他片区启用，身份仍不同，跨区办理一律按越权拒绝。')
  commitPickup((draft) => {
    draft.slips.push({
      no,
      taskId: task.id,
      zoneId: zone.id,
      region: zone.region,
      zoneCode: zone.code,
      generation: zone.generation,
      plotName: zone.plotName,
      waterPoint: zone.waterPoint,
      location: zone.location,
      holder: task.assignee,
      issuedAt: nowIso(),
      bindingNotice: notice,
    })
    addEvent(draft, `技术员按老编号检索到${zone.name}，出示分区选区凭条 ${no}，定位地块「${zone.plotName}」与取水点 ${zone.waterPoint}。`, 'info', '手机端')
  })
  return { ok: true, slipNo: no, message: `已生成分区选区凭条 ${no}` }
}

// ---------------------------------------------------------------------------
// 领用资格（在线领取 / 离线现场领活）
// ---------------------------------------------------------------------------

export interface ClaimInput {
  taskId?: string
  qualificationId?: string
  /** 强制按离线处理（不传则按当前网络状态自动判断）。 */
  forceOffline?: boolean
  operator?: string
}

export function claimQualification(input: ClaimInput): ActionOutcome & { claimId?: string; kind?: string; pending?: boolean } {
  const taskId = input.taskId
  let qualId = input.qualificationId
  if (!qualId && taskId) {
    const qual = taskQualification(pickupState, taskId)
    if (!qual) return { ok: false, message: '该旧任务没有已发出的现场资格，不能领用。' }
    qualId = qual.id
  }
  if (!qualId) return { ok: false, message: '缺少要领用的资格凭证。' }

  const qual = pickupState.qualifications.find((q) => q.id === qualId)
  if (!qual) return { ok: false, message: `找不到资格 ${qualId}` }

  // 身份一致性兜底：资格、任务、分区三者必须指向同一稳定身份。
  const task = findTask(pickupState, qual.taskId)
  const zone = findZone(pickupState, qual.zoneId)
  if (task && zone) {
    const guard = ensureSameZone(task, zone)
    if (!guard.ok) {
      recordDenial(guard.message, qual.zoneCode, zone.id, zone.name, task.id, task.zoneId)
      return { ok: false, denied: true, message: guard.message }
    }
  }

  const channel = input.forceOffline || !isOnline.value ? 'offline' : 'online'
  const slip = pickupState.slips.find((s) => s.taskId === qual.taskId) ?? null
  const built = buildClaim(pickupState, qualId, channel, input.operator ?? OPERATOR_TECH, slip?.no ?? null)
  if (!built.ok || !built.claim) {
    addEvent(pickupState, `领用被拒绝：${built.message}`, 'bad', '手机端', input.operator ?? OPERATOR_TECH)
    persistOnly()
    return { ok: false, denied: true, message: built.message }
  }

  const claim = built.claim
  if (built.duplicate) {
    return {
      ok: true,
      claimId: claim.id,
      kind: claim.kind,
      message: built.message,
    }
  }

  commitPickup((draft) => {
    draft.claims.push(claim)
    const q = draft.qualifications.find((item) => item.id === qualId)!
    if (channel === 'online' && claim.kind === '有效浇水资格') {
      q.status = '已领用'
      q.claimId = claim.id
      const t = draft.tasks.find((item) => item.id === q.taskId)
      if (t && t.status === '待浇') t.status = '已领活'
    }
    const tone = claim.kind === '有效浇水资格' ? 'ok' : 'warn'
    addEvent(
      draft,
      `${channel === 'online' ? '在线领取' : '离线现场领用'}资格 ${q.token} → 结果：${claim.kind}（记录 ${claim.id}，核对时间 ${fmtDateTime(claim.checkedAt)}）。${claim.reason}`,
      tone,
      '手机端',
      input.operator ?? OPERATOR_TECH,
      claim.createdAt,
    )
  })

  return {
    ok: true,
    claimId: claim.id,
    kind: claim.kind,
    pending: claim.kind === '现场待核记录',
    message: claim.kind === '有效浇水资格'
      ? `已取得有效浇水资格（${claim.id}），核对时间 ${fmtDateTime(claim.checkedAt)}。`
      : `本次未取得新的有效浇水资格，仅留下现场待核记录（${claim.id}），核对时间 ${fmtDateTime(claim.checkedAt)}，联网后核对。`,
  }
}

// ---------------------------------------------------------------------------
// 跨区拿旧号办理 —— 必须拒绝并留痕
// ---------------------------------------------------------------------------

export function attemptCrossZone(input: {
  taskId: string
  targetZoneId: string
  code: string
  actor?: string
}): ActionOutcome {
  const task = findTask(pickupState, input.taskId)
  const target = findZone(pickupState, input.targetZoneId)
  if (!task) return { ok: false, message: `找不到旧任务 ${input.taskId}` }
  if (!target) return { ok: false, message: `找不到目标分区 ${input.targetZoneId}` }
  const guard = ensureSameZone(task, target)
  if (guard.ok) {
    return { ok: true, message: '目标分区与旧任务身份一致，可正常办理。' }
  }
  recordDenial(guard.message, input.code, target.id, target.name, task.id, task.zoneId, input.actor ?? OPERATOR_TECH)
  return { ok: false, denied: true, message: guard.message }
}

function recordDenial(
  message: string,
  code: string,
  requestedZoneId: string,
  requestedZoneName: string,
  boundTaskId: string,
  boundZoneId: string,
  actor: string = OPERATOR_TECH,
): void {
  commitPickup((draft) => {
    draft.denials.unshift({
      id: genId('DENY'),
      at: nowIso(),
      actor,
      code,
      requestedZoneId,
      requestedZoneName,
      boundTaskId,
      boundZoneId,
      message,
    })
    addEvent(draft, `越权拦截：${message}`, 'bad', '手机端', actor)
  })
}

// ---------------------------------------------------------------------------
// 凭条办理东区补浇 → 写入既有浇水日志 → 同步旧任务待办
// ---------------------------------------------------------------------------

export interface ProcessWaterInput {
  taskId: string
  liters?: number
  waterDate?: string
  method?: string
  operator?: string
}

export function processSlipWater(input: ProcessWaterInput): ActionOutcome & { waterEntryId?: number; bindingNo?: string } {
  const task = findTask(pickupState, input.taskId)
  if (!task) return { ok: false, message: `找不到任务 ${input.taskId}` }
  const zone = findZone(pickupState, task.zoneId)
  if (!zone) return { ok: false, message: '任务绑定分区缺失，拒绝办理。' }

  // 跨区防护：凭条/任务/分区三者必须同身份。
  const same = ensureSameZone(task, zone)
  if (!same.ok) return { ok: false, denied: true, message: same.message }

  const existing = pickupState.bindings.find((b) => b.taskId === task.id)
  if (existing) {
    return {
      ok: true,
      waterEntryId: existing.waterEntryId,
      message: `该任务已凭条办理过补浇（浇水日志 #${existing.waterEntryId}，状态 ${existing.waterStatus}），不重复入账。`,
    }
  }

  const slip = pickupState.slips.find((s) => s.taskId === task.id)
  if (!slip) {
    const ensured = ensureSlip(task.id)
    if (!ensured.ok) return { ok: false, message: ensured.message }
  }
  const slipNo = pickupState.slips.find((s) => s.taskId === task.id)!.no
  const qual = taskQualification(pickupState, task.id)
  const liters = String(input.liters ?? task.planLiters)
  const waterDate = input.waterDate ?? new Date().toISOString().slice(0, 10)
  const method = input.method ?? '分区取水栓软管补浇'
  const operator = input.operator ?? OPERATOR_TECH

  // 写入既有浇水日志模块（nursery-marker:entries / water），字段沿用该模块结构并追加绑定信息。
  const rows = listRows('water')
  const nextId = Math.max(0, ...rows.map((row) => Number(row.id) || 0)) + 1
  const entry: EntryRow = {
    id: nextId,
    status: '待确认',
    pending: true,
    abnormal: false,
    浇水日期: waterDate,
    浇水量升: liters,
    浇水方式: method,
    水源类型: `${zone.waterPoint}（${task.region}${task.generation === 'old' ? '旧' : '新'}${task.zoneCode}）`,
    登记编号: `WATE-PK-${nextId}-${task.zoneCode}`,
    负责人: operator,
    附注: `同号取水凭条 ${slipNo}；关联旧任务 ${task.businessNo}（${task.id}）；稳定分区标识 ${zone.id}；` +
      `定位：${zone.plotName} / ${zone.location}；办理结果已同步旧任务待办。`,
    // 追加的同号分区绑定字段（water 模块 meta 已登记这些列）。
    取水分区: task.zoneCode,
    所属片区: task.region,
    号段世代: task.generation === 'old' ? '旧号' : '新号',
    选区凭条号: slipNo,
    关联任务: task.id,
    分区稳定标识: zone.id,
    核对时间: fmtDateTime(nowIso()),
  }
  saveRows('water', [...rows, entry])

  const binding: WaterBinding = {
    waterEntryId: nextId,
    taskId: task.id,
    zoneId: zone.id,
    region: task.region,
    zoneCode: task.zoneCode,
    generation: task.generation,
    slipNo,
    qualificationId: qual?.id ?? '',
    liters: Number(liters) || task.planLiters,
    waterDate,
    waterStatus: '待确认',
    createdAt: nowIso(),
    approvedAt: null,
    settlementNo: null,
    settledAt: null,
  }

  commitPickup((draft) => {
    draft.bindings.push(binding)
    const t = draft.tasks.find((item) => item.id === task.id)!
    t.status = '已浇待核准'
    t.todoSynced = true
    addEvent(
      draft,
      `技术员凭选区凭条 ${slipNo} 在浇水日志处理${task.region}旧 ${task.zoneCode} 补浇 ${liters} 升` +
        `（日志 #${nextId}，待确认），办理结果已同步到旧任务 ${task.businessNo} 待办。`,
      'ok',
      '手机端',
      operator,
    )
  })

  return {
    ok: true,
    waterEntryId: nextId,
    message: `已凭凭条 ${slipNo} 办理${task.region}${task.zoneCode}补浇 ${liters} 升并写入浇水日志 #${nextId}；旧任务待办已同步（状态：已浇待核准）。`,
  }
}

/** 在浇水日志中核准原实浇（复用既有 water 模块的状态流转）。 */
export function approveActualWater(bindingWaterEntryId?: number): ActionOutcome {
  const binding = bindingWaterEntryId
    ? pickupState.bindings.find((b) => b.waterEntryId === bindingWaterEntryId)
    : pickupState.bindings.find((b) => b.waterStatus === '待确认')
  if (!binding) return { ok: false, message: '没有待核准的凭条办理实浇记录。' }
  const result = runAction('water', binding.waterEntryId, '确认浇水')
  if (!result.ok) return { ok: false, message: result.message }
  reconcileWaterBindings()
  commitPickup((draft) => {
    const b = draft.bindings.find((item) => item.waterEntryId === binding.waterEntryId)
    if (b) {
      b.waterStatus = '已确认'
      b.approvedAt = b.approvedAt ?? nowIso()
    }
    const t = draft.tasks.find((item) => item.id === b?.taskId)
    if (t && t.status === '已浇待核准') t.status = '已核准'
    addEvent(draft, `已核准${b?.region ?? ''} ${b?.zoneCode ?? ''} 原实浇（浇水日志 #${binding.waterEntryId}），核准记录长期可查。`, 'ok', '主管台')
  })
  return { ok: true, message: `浇水日志 #${binding.waterEntryId} 已核准（已确认），原实浇可在浇水日志与本页台账中查询。` }
}

// ---------------------------------------------------------------------------
// 正式结算（资格失效后必须拒绝）
// ---------------------------------------------------------------------------

export function settleBinding(waterEntryId: number, operator: string = OPERATOR_TECH): ActionOutcome {
  const guard = settleGuard(pickupState, waterEntryId)
  if (!guard.ok) {
    commitPickup((draft) => {
      addEvent(draft, `正式结算被拦截：${guard.message}`, 'bad', '手机端', operator)
    })
    return { ok: false, denied: true, message: guard.message }
  }
  const no = `JS-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${genId('S').slice(-4).toUpperCase()}`
  let outcome: ActionOutcome = { ok: true, message: '' }
  commitPickup((draft) => {
    const binding = draft.bindings.find((b) => b.waterEntryId === waterEntryId)!
    binding.settlementNo = no
    binding.settledAt = nowIso()
    draft.settlements.unshift({
      no,
      bindingId: binding.waterEntryId,
      waterEntryId: binding.waterEntryId,
      qualificationId: binding.qualificationId,
      liters: binding.liters,
      at: nowIso(),
      operator,
      status: '已结算',
    })
    addEvent(draft, `已核准原实浇 #${waterEntryId} 凭有效资格 ${binding.qualificationId} 办理正式结算 ${no}（${binding.liters} 升）。`, 'ok', '手机端', operator)
    outcome = { ok: true, message: `结算完成：结算单 ${no}，${binding.liters} 升。` }
  })
  return outcome
}

// ---------------------------------------------------------------------------
// 主管撤销（另一入口）：提交申请 → 待受理；联网同步时受理并收回资格
// ---------------------------------------------------------------------------

export function submitRevocation(input: {
  taskId: string
  reason?: string
  actor?: string
  entry?: string
}): ActionOutcome & { revocationId?: string } {
  const task = findTask(pickupState, input.taskId)
  if (!task) return { ok: false, message: `找不到要撤销的任务 ${input.taskId}` }
  if (task.status === '已撤销') return { ok: false, message: `任务 ${task.businessNo} 已撤销，无需重复提交。` }
  const open = pickupState.revocations.find((r) => r.taskId === task.id && r.status === '待受理')
  if (open) {
    return { ok: true, revocationId: open.id, message: `撤销申请 ${open.id} 已提交，正在等待受理结果；资格收回尚未确认。` }
  }
  const qual = taskQualification(pickupState, task.id)
  if (!qual) return { ok: false, message: `任务 ${task.businessNo} 没有发出过现场资格，无法撤销资格。` }
  const conflictClaim = pickupState.claims
    .filter((c) => c.qualificationId === qual.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
  const id = genId('REV')
  const at = nowIso()

  commitPickup((draft) => {
    draft.revocations.unshift({
      id,
      taskId: task.id,
      qualificationId: qual.id,
      zoneId: task.zoneId,
      region: task.region,
      zoneCode: task.zoneCode,
      generation: task.generation,
      submittedAt: at,
      submittedBy: input.actor ?? OPERATOR_SUPERVISOR,
      entry: input.entry ?? '主管台·撤销东区待浇入口',
      reason: input.reason ?? '东区旧 07 分区已停用，编号由西区新 07 复用，撤销东区待浇安排并收回已发现场资格。',
      status: '待受理',
      acceptedAt: null,
      decidedAt: null,
      conflictClaimId: conflictClaim?.id ?? null,
    })
    const t = draft.tasks.find((item) => item.id === task.id)!
    t.status = '撤销申请中'
    const q = draft.qualifications.find((item) => item.id === qual.id)
    if (q) q.status = '撤销申请中'
    addEvent(
      draft,
      `主管从另一入口提交撤销${task.region}旧 ${task.zoneCode} 待浇申请（${id}）；是否已收回先前发出的资格 ${qual.token} 尚未确认，两页办理可能冲突。`,
      'warn',
      '主管台',
      input.actor ?? OPERATOR_SUPERVISOR,
      at,
    )
  })

  return {
    ok: true,
    revocationId: id,
    message: `撤销申请 ${id} 已提交（待受理）。受理结果与资格收回状态需联网核对后确认；在此之前手机端的领用只能产生现场待核记录。`,
  }
}

/** 联网核对：受理撤销、收回资格、对账离线待核记录。 */
export function syncCentral(): ActionOutcome {
  if (!isOnline.value) {
    return { ok: false, message: '当前处于离线状态，无法核对中心受理结果；本机离线结果已标注核对时间，联网后再同步。' }
  }
  reconcileWaterBindings()
  const summary = reconcileOnConnect(pickupState)
  commitPickup((draft) => {
    if (summary.accepted.length) {
      addEvent(draft, `联网核对完成：撤销申请 ${summary.accepted.join('、')} 已受理，对应现场资格已实际收回，东区旧任务置为已撤销。`, 'warn', '系统')
    }
    if (summary.reconciled.length) {
      addEvent(draft, `离线记录对账完成：${summary.reconciled.length} 条现场待核记录已按资格最终状态核对（${summary.reconciled.join('、')}）。`, 'info', '系统')
    }
    if (!summary.accepted.length && !summary.reconciled.length) {
      addEvent(draft, '联网核对完成：暂无待受理撤销或待核记录。', 'info', '系统')
    }
  })
  return {
    ok: true,
    message: `联网核对完成：受理撤销 ${summary.accepted.length} 条，对账离线待核记录 ${summary.reconciled.length} 条；最近核对时间 ${fmtDateTime(pickupState.phoneLastSyncAt)}。`,
  }
}

/** 交班说明文本。 */
export function handoverText(): string {
  reconcileWaterBindings()
  return buildHandoverText(pickupState)
}

/** 供控制台/验收脚本检查的只读快照。 */
export function pickupSnapshot() {
  return JSON.parse(JSON.stringify(pickupState)) as typeof pickupState
}

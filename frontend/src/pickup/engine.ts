import {
  fmtDateTime,
  genId,
  nowIso,
  type ActionOutcome,
  type FieldClaim,
  type PickupState,
  type PickupZone,
  type WaterTask,
} from './model'

/** 按编号/片区/名称检索分区；空查询返回全部。 */
export function searchZones(state: PickupState, rawQuery: string): PickupZone[] {
  const query = rawQuery.trim()
  if (!query) return state.zones
  const haystack = (zone: PickupZone) =>
    [zone.code, zone.region, zone.name, zone.id, zone.plotName, zone.waterPoint, zone.location, zone.searchHint]
      .join(' ')
  return state.zones.filter((zone) => haystack(zone).includes(query))
}

export function findZone(state: PickupState, zoneId: string): PickupZone | undefined {
  return state.zones.find((zone) => zone.id === zoneId)
}

export function findTask(state: PickupState, taskId: string): WaterTask | undefined {
  return state.tasks.find((task) => task.id === taskId)
}

/** 一个任务当前绑定的现场资格（取最新发出的一条）。 */
export function taskQualification(state: PickupState, taskId: string) {
  const list = state.qualifications.filter((q) => q.taskId === taskId)
  return list[list.length - 1]
}

export function openRevocationForQual(state: PickupState, qualificationId: string) {
  return state.revocations.find(
    (r) => r.qualificationId === qualificationId && r.status === '待受理',
  )
}

export function validClaimForQual(state: PickupState, qualificationId: string): FieldClaim | undefined {
  return state.claims.find((c) => c.qualificationId === qualificationId && c.status === '有效')
}

/**
 * 跨区/串号校验：办理目标分区必须与历史任务的稳定身份完全一致。
 * 只比对编号 "07" 是不够的——必须同时比对片区与号段世代。
 */
export function ensureSameZone(task: WaterTask, zone: PickupZone): ActionOutcome {
  if (task.zoneId === zone.id && task.region === zone.region && task.zoneCode === zone.code && task.generation === zone.generation) {
    return { ok: true, message: '分区身份一致' }
  }
  const message =
    `跨区拿旧号办理属于越权，已拒绝：旧任务 ${task.businessNo} 绑定的是${task.region}旧 ${task.zoneCode}` +
    `（${task.zoneId}），不能在${zone.region}${zone.generation === 'new' ? '新' : ''} ${zone.code}` +
    `（${zone.id}）办理。同号不同区，历史任务不得错绑到重新使用同号的分区。`
  return { ok: false, denied: true, message }
}

export interface ClaimDecision {
  denied: boolean
  duplicate?: FieldClaim
  kind: FieldClaim['kind']
  status: FieldClaim['status']
  reason: string
}

/**
 * 领用决策（纯规则）：
 * - 在线且资格仍有效：首次领取 → 取得「有效浇水资格」；重复领取 → 幂等返回已有有效记录。
 * - 资格已收回/过期：一律拒绝，不得再产生资格。
 * - 离线：无法与中心核对资格效力（尤其存在未决撤销/冲突或本机已有有效领取），
 *   只能留下「现场待核记录」，标明本机核对时间，联网后再核对。
 */
export function decideClaim(
  state: PickupState,
  qualificationId: string,
  channel: 'online' | 'offline',
): ClaimDecision | { denied: true; reason: string } {
  const qual = state.qualifications.find((q) => q.id === qualificationId)
  if (!qual) return { denied: true, reason: `找不到资格凭证 ${qualificationId}` }

  if (qual.status === '已收回') {
    return {
      denied: true,
      reason: `资格 ${qual.token} 已随撤销受理被实际收回（失效时间 ${fmtDateTime(qual.revokedAt)}），不得再领用或用于正式结算。`,
    }
  }
  if (qual.status === '已过期') {
    return { denied: true, reason: `资格 ${qual.token} 已过有效期，不得再领用。` }
  }

  const existingValid = validClaimForQual(state, qual.id)
  const openRev = openRevocationForQual(state, qual.id)

  if (channel === 'online') {
    if (existingValid) {
      return {
        denied: false,
        duplicate: existingValid,
        kind: '有效浇水资格',
        status: '有效',
        reason: `该资格已于 ${fmtDateTime(existingValid.checkedAt)} 在线领取，已取得有效浇水资格 ${existingValid.id}，无需重复领取。`,
      }
    }
    if (openRev) {
      // 在线但撤销申请已提交、尚未受理：中心视角仍未收回，允许领取但记录冲突提示。
      return {
        denied: false,
        kind: '有效浇水资格',
        status: '有效',
        reason: `在线核对：撤销申请 ${openRev.id} 尚在待受理，资格仍有效；本次领取取得有效浇水资格，冲突将在受理后核对。`,
      }
    }
    return {
      denied: false,
      kind: '有效浇水资格',
      status: '有效',
      reason: '在线核对通过：资格凭证有效且绑定东区旧 07，本次取得有效浇水资格。',
    }
  }

  // 离线分支：永不凭空签发新的有效资格。
  if (openRev && existingValid) {
    return {
      denied: false,
      kind: '现场待核记录',
      status: '待核',
      reason:
        `离线尝试领用先前发出的资格 ${qual.token}：主管撤销申请 ${openRev.id} 已提交但受理结果未确认，` +
        `且本机已有有效领取 ${existingValid.id}；断网下无法确认资格当前效力，本次仅留存现场待核记录。`,
    }
  }
  if (openRev) {
    return {
      denied: false,
      kind: '现场待核记录',
      status: '待核',
      reason:
        `离线尝试领用：存在未决撤销申请 ${openRev.id}（${openRev.status}），资格是否已收回未知；` +
        `按办理冲突处理，本次仅留存现场待核记录，不取得新的有效浇水资格。`,
    }
  }
  if (existingValid) {
    return {
      denied: false,
      kind: '现场待核记录',
      status: '待核',
      reason: `离线重复领用：本机已有有效浇水资格 ${existingValid.id}（核对时间 ${fmtDateTime(existingValid.checkedAt)}）；断网无法再次核验，本次仅留现场待核记录。`,
    }
  }
  return {
    denied: false,
    kind: '现场待核记录',
    status: '待核',
    reason: '当前无网络，无法在线核验先前发出的资格效力；已在本机留下现场待核记录并标注核对时间，返回联网后核对。',
  }
}

/** 构造一条领活记录（不落库，由 action 提交）。 */
export function buildClaim(
  state: PickupState,
  qualificationId: string,
  channel: 'online' | 'offline',
  operator: string,
  slipNo: string | null,
  at: string = nowIso(),
): { ok: boolean; claim?: FieldClaim; duplicate?: boolean; message: string } {
  const qual = state.qualifications.find((q) => q.id === qualificationId)
  if (!qual) return { ok: false, message: `找不到资格凭证 ${qualificationId}` }
  const decision = decideClaim(state, qualificationId, channel)
  if ('denied' in decision && decision.denied) {
    return { ok: false, message: decision.reason }
  }
  const d = decision as ClaimDecision
  if (d.duplicate) {
    return { ok: true, claim: d.duplicate, duplicate: true, message: d.reason }
  }
  const claim: FieldClaim = {
    id: genId('CLM'),
    taskId: qual.taskId,
    qualificationId: qual.id,
    zoneId: qual.zoneId,
    region: qual.region,
    zoneCode: qual.zoneCode,
    generation: qual.generation,
    channel,
    kind: d.kind,
    status: d.status,
    checkedAt: at,
    createdAt: at,
    operator,
    slipNo,
    reason: d.reason,
    reconcileNote: null,
    reconciledAt: null,
  }
  return { ok: true, claim, duplicate: false, message: d.reason }
}

/**
 * 联网核对：受理所有待受理撤销（本本地数据层中主管台即中心入口，联网同步即受理），
 * 收回资格、撤销任务，并把离线待核记录按最终状态对账。
 */
export function reconcileOnConnect(state: PickupState, at: string = nowIso()): {
  accepted: string[]
  reconciled: string[]
} {
  const accepted: string[] = []
  const reconciled: string[] = []

  for (const rev of state.revocations) {
    if (rev.status !== '待受理') continue
    rev.status = '已受理·资格已收回'
    rev.acceptedAt = at
    rev.decidedAt = at
    accepted.push(rev.id)
    const qual = state.qualifications.find((q) => q.id === rev.qualificationId)
    if (qual && qual.status !== '已收回') {
      qual.status = '已收回'
      qual.revokedAt = at
    }
    const task = state.tasks.find((t) => t.id === rev.taskId)
    if (task && task.status !== '已核准') {
      task.status = '已撤销'
    }
  }

  for (const claim of state.claims) {
    if (claim.status !== '待核') continue
    const qual = state.qualifications.find((q) => q.id === claim.qualificationId)
    if (qual?.status === '已收回' || qual?.status === '已过期') {
      claim.status = '驳回'
      claim.reconcileNote =
        `联网核对（${fmtDateTime(at)}）：关联资格 ${qual.token} 已随撤销受理实际失效，` +
        `本次离线领用未取得有效浇水资格，现场待核记录不予补登；此前已取得的有效领取与已核准原实浇仍保留可查。`
      claim.reconciledAt = at
      reconciled.push(claim.id)
    } else if (channelOf(claim) === 'offline') {
      claim.status = '已补登有效'
      claim.kind = '有效浇水资格'
      claim.reconcileNote = `联网核对（${fmtDateTime(at)}）：资格仍然有效，离线待核记录补登为有效浇水资格。`
      claim.reconciledAt = at
      reconciled.push(claim.id)
    }
  }

  state.phoneLastSyncAt = at
  return { accepted, reconciled }
}

function channelOf(claim: FieldClaim): 'online' | 'offline' {
  return claim.channel
}

/** 交班说明：明确实际去了东区还是西区，且旧实浇只可能挂在东区身份下。 */
export function buildHandoverText(state: PickupState, at: string = nowIso()): string {
  const eastBindings = state.bindings.filter((b) => b.region === '东区')
  const westBindings = state.bindings.filter((b) => b.region === '西区')
  const lines: string[] = []
  lines.push(`交班说明（核对时间 ${fmtDateTime(at)}）`)
  if (eastBindings.length === 0) {
    lines.push('东区旧 07：今日尚无已办理的补浇实浇记录。')
  } else {
    for (const b of eastBindings) {
      const zone = findZone(state, b.zoneId)
      lines.push(
        `实际前往【东区】旧 ${b.zoneCode}（${b.zoneId}${zone ? `，${zone.plotName}` : ''}）：` +
          `凭选区凭条 ${b.slipNo} 补浇 ${b.liters} 升，浇水日志 #${b.waterEntryId}（状态：${b.waterStatus}）。`,
      )
    }
  }
  if (westBindings.length === 0) {
    lines.push('西区新 07（Z-WEST-07-NEW）：今日新任务范围内无任何旧号实浇记录，东区旧实浇不会落到西区。')
  } else {
    for (const b of westBindings) {
      lines.push(`西区新 ${b.zoneCode}：${b.slipNo} 实浇 ${b.liters} 升（日志 #${b.waterEntryId}）。`)
    }
  }
  const wentEast = eastBindings.length > 0
  const wentWest = westBindings.length > 0
  if (wentEast && !wentWest) lines.push('交班结论：本次补浇实际去的是【东区】旧 07，不是同号的西区新 07。')
  else if (wentWest && !wentEast) lines.push('交班结论：本次实际去的是【西区】新 07。')
  else if (wentEast && wentWest) lines.push('交班结论：东区旧 07 与西区新 07 均有实浇，已按稳定分区身份分别记账。')
  else lines.push('交班结论：本轮暂无实地浇水记录可说明去向。')
  return lines.join('\n')
}

/** 结算准入：已核准原实浇 + 关联现场资格仍有效；资格实际失效后禁止正式结算。 */
export function settleGuard(state: PickupState, bindingId: number): ActionOutcome & { qualificationId?: string } {
  const binding = state.bindings.find((b) => b.waterEntryId === bindingId)
  if (!binding) return { ok: false, message: `找不到浇水日志 #${bindingId} 对应的取水办理绑定` }
  if (binding.waterStatus !== '已确认') {
    return { ok: false, message: `原实浇（日志 #${binding.waterEntryId}）尚未核准（当前：${binding.waterStatus}），不能正式结算。` }
  }
  const qual = state.qualifications.find((q) => q.id === binding.qualificationId)
  if (!qual) return { ok: false, message: '该实浇缺少关联的现场资格凭证，不能结算。' }
  if (qual.status === '已收回' || qual.status === '已过期') {
    return {
      ok: false,
      denied: true,
      qualificationId: qual.id,
      message:
        `现场资格 ${qual.token} 已实际失效（状态：${qual.status}${qual.revokedAt ? `，失效时间 ${fmtDateTime(qual.revokedAt)}` : ''}），` +
        `不得再用于正式结算；但已核准的原实浇（浇水日志 #${binding.waterEntryId}）仍保留可查。`,
    }
  }
  const validClaim = validClaimForQual(state, qual.id)
  if (!validClaim) {
    return { ok: false, message: `资格 ${qual.token} 尚无有效领用记录，不能结算。` }
  }
  return { ok: true, qualificationId: qual.id, message: '结算准入通过' }
}

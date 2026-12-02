/**
 * 同号分区取水定位 —— 领域模型。
 *
 * 核心约束：分区编号（如 07）在东区/西区被重复使用，因此一切办理都必须绑定
 * 「稳定分区标识 + 片区 + 编号 + 号段世代」，历史任务永远绑定它当时的分区身份，
 * 不能因为西区后来启用了新 07 就把旧任务/旧实浇错绑过去。
 */

export type Region = '东区' | '西区'

/** old：停用的旧号分区（东区旧 07）；new：重新启用同号的新分区（西区新 07）。 */
export type ZoneGeneration = 'old' | 'new'

export type ZoneStatus = '待启用' | '启用' | '已停用'

export interface PickupZone {
  /** 全局稳定标识，例如 Z-EAST-07-OLD / Z-WEST-07-NEW，跨页面、跨标签页不变。 */
  id: string
  region: Region
  /** 老编号 / 新编号，例如 "07"。 */
  code: string
  generation: ZoneGeneration
  /** 界面全称，例如「东区 · 07 号分区（旧编号）」。 */
  name: string
  status: ZoneStatus
  /** 应补浇的那块地。 */
  plotName: string
  /** 取水定位：取水栓/取水口编号与位置。 */
  waterPoint: string
  location: string
  coordinates: string
  areaMu: string
  irrigation: string
  enabledAt: string | null
  deactivatedAt: string | null
  /** 检索备注，帮助技术员按老编号找到正确分区。 */
  searchHint: string
}

export type TaskStatus =
  | '待浇'
  | '已领活'
  | '已浇待核准'
  | '已核准'
  | '撤销申请中'
  | '已撤销'

export interface WaterTask {
  id: string
  /** 工作单业务号，例如 OLD-E07-20261201。 */
  businessNo: string
  title: string
  /** 稳定绑定到具体分区身份，而不是只存 "07"。 */
  zoneId: string
  region: Region
  zoneCode: string
  generation: ZoneGeneration
  /** 工作单日期（昨日 = 2026-12-01）。 */
  taskDate: string
  planLiters: number
  assignee: string
  /** 旧任务入口 / 今日新任务。 */
  source: '旧任务入口' | '今日新任务'
  status: TaskStatus
  /** 办理结果是否已同步回旧任务待办。 */
  todoSynced: boolean
  createdAt: string
  note: string
}

/** 现场资格（昨日已发出、允许到地头领用的凭证）。 */
export type QualificationStatus =
  | '已发出'
  | '已领用'
  | '撤销申请中'
  | '已收回'
  | '已过期'

export interface Qualification {
  id: string
  /** 资格凭证号，印在选区凭条/工作单上。 */
  token: string
  taskId: string
  zoneId: string
  region: Region
  zoneCode: string
  generation: ZoneGeneration
  issuedAt: string
  issuedBy: string
  validFrom: string
  expiresAt: string
  status: QualificationStatus
  /** 在线领取后产生的有效领活记录 id。 */
  claimId: string | null
  revokeRequestId: string | null
  revokedAt: string | null
}

/** 领活结果两类：取得有效浇水资格 / 仅留下现场待核记录。 */
export type ClaimKind = '有效浇水资格' | '现场待核记录'
export type ClaimStatus = '有效' | '待核' | '驳回' | '已补登有效'
export type ClaimChannel = 'online' | 'offline'

export interface FieldClaim {
  id: string
  taskId: string
  qualificationId: string
  zoneId: string
  region: Region
  zoneCode: string
  generation: ZoneGeneration
  channel: ClaimChannel
  kind: ClaimKind
  status: ClaimStatus
  /** 本机核对/办理时间（离线结果也必须标明）。 */
  checkedAt: string
  createdAt: string
  operator: string
  slipNo: string | null
  reason: string
  /** 联网核对后的结论。 */
  reconcileNote: string | null
  reconciledAt: string | null
}

/** 分区选区凭条：技术员按老编号检索后，凭它定位到唯一地块/取水点。 */
export interface ZoneSlip {
  no: string
  taskId: string
  zoneId: string
  region: Region
  zoneCode: string
  generation: ZoneGeneration
  plotName: string
  waterPoint: string
  location: string
  holder: string
  issuedAt: string
  /** 凭条上的防串号声明。 */
  bindingNotice: string
}

export type RevocationStatus = '待受理' | '已受理·资格已收回' | '已驳回'

export interface RevocationRequest {
  id: string
  taskId: string
  qualificationId: string
  zoneId: string
  region: Region
  zoneCode: string
  generation: ZoneGeneration
  submittedAt: string
  submittedBy: string
  entry: string
  reason: string
  status: RevocationStatus
  acceptedAt: string | null
  decidedAt: string | null
  /** 提交时与之冲突的领用记录（若有）。 */
  conflictClaimId: string | null
}

/** 跨区拿旧号办理被拒绝的留痕。 */
export interface CrossZoneDenial {
  id: string
  at: string
  actor: string
  code: string
  requestedZoneId: string
  requestedZoneName: string
  boundTaskId: string
  boundZoneId: string
  message: string
}

/** 同号取水办理与既有「浇水日志」模块之间的绑定。 */
export interface WaterBinding {
  /** nursery-marker:entries 中 water 行的数字 id。 */
  waterEntryId: number
  taskId: string
  zoneId: string
  region: Region
  zoneCode: string
  generation: ZoneGeneration
  slipNo: string
  qualificationId: string
  liters: number
  waterDate: string
  /** 镜像浇水日志行状态。 */
  waterStatus: string
  createdAt: string
  approvedAt: string | null
  settlementNo: string | null
  settledAt: string | null
}

export interface SettlementRecord {
  no: string
  bindingId: number
  waterEntryId: number
  qualificationId: string
  liters: number
  at: string
  operator: string
  status: '已结算'
}

export interface PickupEvent {
  id: string
  at: string
  actor: string
  page: '手机端' | '主管台' | '系统'
  tone: 'info' | 'ok' | 'warn' | 'bad'
  text: string
}

export interface PickupState {
  version: number
  zones: PickupZone[]
  tasks: WaterTask[]
  qualifications: Qualification[]
  claims: FieldClaim[]
  slips: ZoneSlip[]
  revocations: RevocationRequest[]
  denials: CrossZoneDenial[]
  bindings: WaterBinding[]
  settlements: SettlementRecord[]
  events: PickupEvent[]
  /** 手机端最近一次与中心联网核对时间。 */
  phoneLastSyncAt: string | null
  scenarioResetAt: string
}

export interface ActionOutcome {
  ok: boolean
  /** 软结果（例如离线只留下待核记录）时为 true，UI 用警示色展示而不是抛错。 */
  pending?: boolean
  denied?: boolean
  message: string
  id?: string
}

export const PICKUP_STORAGE_KEY = 'nursery-marker:pickup-v1'
export const PICKUP_NET_KEY = 'nursery-marker:pickup-net-v1'

export const OPERATOR_TECH = '技术员·林涧'
export const OPERATOR_SUPERVISOR = '主管·沈澜'

export function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

/** 本地时区格式化（验收环境时钟为 2026-12-02，与剧本日期一致）。 */
export function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return String(iso)
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ` +
    `${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`
}

export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return String(iso).slice(0, 10)
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

export function nowIso(): string {
  return new Date().toISOString()
}

let idCounter = 0
export function genId(prefix: string): string {
  idCounter += 1
  const rand = Math.random().toString(36).slice(2, 7)
  return `${prefix}-${Date.now().toString(36)}-${idCounter}${rand}`
}

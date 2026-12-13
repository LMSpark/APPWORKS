/**
 * @module app:platform-adapters/tenant/enterprise-identity
 * 职责：为本企业配置和应用使用申请核对当前企业原键。
 * 边界：企业身份只限定办理范围，个人数据能力由正式查询提供。
 */
import type {LowcodeSession} from '../api'

/** 人员信息可缺省企业键。若返回，必须与企业主键原值一致。 */
export function requireCurrentEnterpriseId(session: LowcodeSession | null): string {
  const id = session?.enterprise.id
  if (!id) throw Error('当前会话缺少企业主键')
  if (id.trim() !== id) throw Error('当前会话企业主键格式无效')
  const memberId = session.identity.enterpriseId
  if (memberId !== null && memberId !== id) throw Error('登录人与当前企业身份不一致，请核对企业主键')
  return id
}

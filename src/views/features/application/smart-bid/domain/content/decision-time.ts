/**
 * @module app:views/features/application/smart-bid/domain/content/decision-time
 * 职责：按来源日历与时区解析业务决定时刻。
 * 边界：只解析有明确时区的业务时刻，是否生效由原决定合同判断。
 * AI用途：先验证来源日历和时区，再按绝对时刻比较决定先后及期限。
 */
/** 先按来源时区的日历日期核实年月日，再比较绝对时刻，避免无效日期自动延至次月。 */
export function readDecisionTime(value:string):number|undefined {
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/u.test(value))return undefined
 const date=value.slice(0,10),parsed=Date.parse(value)
 if(!Number.isFinite(parsed)||new Date(date).toISOString().slice(0,10)!==date)return undefined
 return parsed
}

/** 登记与办理必须具备可核验的时刻，缺失时沿用所属业务的错误合同。 */
export function parseDecisionTime(value:string,error:string):number {
 const parsed=readDecisionTime(value)
 if(parsed===undefined)throw Error(error)
 return parsed
}

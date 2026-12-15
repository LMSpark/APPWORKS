/** @module app:views/features/application/smart-bid/domain/content/decision-time */
/** 先按来源时区的日历日期核实年月日，再比较绝对时刻，避免无效日期自动延至次月。 */
export function parseDecisionTime(value:string,error:string):number {
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/u.test(value))throw Error(error)
 const date=value.slice(0,10),parsed=Date.parse(value)
 if(!Number.isFinite(parsed)||new Date(date).toISOString().slice(0,10)!==date)throw Error(error)
 return parsed
}

/** rowsChanged 事件按微任务合并，保证同一同步批次只通知一次，同时让 Vue nextTick 可观测。 */
export const REQUEST_SUPERSEDED_MESSAGE = 'Request superseded'
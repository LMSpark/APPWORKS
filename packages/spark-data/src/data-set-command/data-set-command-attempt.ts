/**
 * @module @spark-appworks/spark-data:data-set-command/data-set-command-attempt
 * 职责：记录一次命令从准备到结束的执行状态。
 * 边界：同一业务目标可有多次调用，不能把前一次回执算给后一次。
 * AI用途：核对迟到响应和重复提交对应的调用次序。
 */
type DataSetCommandAttemptState = 'prepared' | 'dispatched' | 'failed' | 'unknown' | 'confirmed'

/** One command identity's execution lifecycle; no transport, result, or page state is owned here. */
export class DataSetCommandAttempt {
  #state: DataSetCommandAttemptState = 'prepared'

  /** 判断命令是否已准备且尚未发出。 */
  public isPrepared(): boolean {return this.#state === 'prepared'}
  /** 判断是否已经发出命令。 */
  public isDispatched(): boolean {return this.#state === 'dispatched'}
  /** 判断本次尝试是否已有明确失败结论。 */
  public isFailed(): boolean {return this.#state === 'failed'}
  /** 判断已发出的操作是否仍待核验。 */
  public isUnknown(): boolean {return this.#state === 'unknown'}
  /** 判断服务结果是否已确认。 */
  public isConfirmed(): boolean {return this.#state === 'confirmed'}
  /** 判断当前尝试是否仍处于活动状态。 */
  public isActive(): boolean {return this.#state === 'dispatched' || this.#state === 'unknown'}

  /** 标记请求已发出，后续异常须区分失败与未知。 */
  public dispatch(): void {
    if (!this.isPrepared()) throw new Error('SPARK_COMMAND_ATTEMPT: 原命令未处于待发送状态')
    this.#state = 'dispatched'
  }

  /** 将本次尝试记为已确认。 */
  public confirm(): void {
    if (!this.isDispatched()) throw new Error('SPARK_COMMAND_ATTEMPT: 原命令尚未发送，不能确认')
    this.#state = 'confirmed'
  }

  /** 记录已有明确失败依据的尝试。 */
  public fail(): void {
    this.#state = 'failed'
  }

  /** 记录结果不明的请求，保留核验入口。 */
  public unknown(): void {
    this.#state = 'unknown'
  }

  /** 按尝试状态约束重置本次命令。 */
  public reset(): void {
    this.#state = 'prepared'
  }
}

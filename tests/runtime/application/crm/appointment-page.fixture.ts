import {isRecord, type HttpResponse, type RequestConfig} from '@spark-appworks/spark-utils'
import {ApiBackend} from '../../page/api-provider/api-provider.fixture'

/** Return one fewer appointment than the response count promises on the chosen page. */
export class IncompleteAppointmentPageBackend extends ApiBackend {
  incomplete = true

  constructor(private readonly targetPage = 1) {super()}

  protected override async executeRequest(request: RequestConfig): Promise<HttpResponse<unknown>> {
    const response = await super.executeRequest(request)
    if (!this.incomplete || !isRecord(request.data)) return response
    const tables = request.data['Table'], table = Array.isArray(tables) ? tables[0] : undefined
    const page = request.data['PageParam']
    if (!isRecord(table) || table['Name'] !== 'Base_User_DJ' || !isRecord(page) || page['index'] !== this.targetPage) return response
    const envelope = response.data, result = isRecord(envelope) ? envelope['Result'] : undefined
    const data = isRecord(result) ? result['data'] : undefined
    if (!isRecord(envelope) || !isRecord(result) || !isRecord(data) || !Array.isArray(data['Items']) || !data['Items'].length) {
      throw Error('Expected an appointment page with at least one row')
    }
    return {...response, data: {...envelope, Result: {...result, data: {...data, Items: data['Items'].slice(1)}}}}
  }
}

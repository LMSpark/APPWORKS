/**
 * @module @spark-appworks/spark-component:components/containers/layout/passthrough/RendererWatermark.props
 * 职责：声明水印的页面配置。
 * 边界：子节点由透传工厂递归渲染。
 * AI用途：为 r-watermark 选择可序列化属性。
 */
import type { SparkNodeProps } from '../../../shared-types'

/** 水印的布局配置。 */
export type RWatermarkProps = SparkNodeProps & {
  /** SPARK 注册类型，由工厂消费，不传给底层控件。 */
  type?: 'r-watermark'
  /** 水印宽度 */
  width?: number
  /** 水印高度 */
  height?: number
  /** 旋转角度 */
  rotate?: number
  /** 水印层叠顺序 */
  zIndex?: number
  /** 单行或多行文字 */
  content?: string | string[]
  /** 水印图片地址 */
  image?: string
  /** 水平和垂直间距 */
  gap?: [number, number]
  /** 水平和垂直起始偏移 */
  offset?: [number, number]
}

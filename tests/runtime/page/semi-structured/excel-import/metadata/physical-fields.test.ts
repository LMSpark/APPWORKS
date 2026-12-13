import {describe,it,expect} from 'vitest'
import {ApiBackend} from '../../../api-provider/api-provider.fixture'
import {createSourceDataSet,sourceRecords,SOURCE_SCENE} from '../../../structured-config/data-code/source-picker/fixture'
import {excelDesignRuntime} from '../excel-import-design.fixture'
import {ExcelPhysicalFieldDirectory} from '@/platform-adapters/resources/semi-structured/excel-import/metadata/physical-fields'
describe('original independent physical field directories',()=>{
 it('binds root and detail physical fields independently without changing the selected node',async()=>{
  const http=new ApiBackend();http.records=sourceRecords();const source=await createSourceDataSet(http)
  const f=await excelDesignRuntime({Base_ImportData_Config:[{rowid:'C1',schemeid:'E1',pid:'E1',relatedappid:'A1',table:'数据库一@table_one'},{rowid:'C2',schemeid:'E1',pid:'C1',relatedappid:'A2',table:'数据库二@table_two'}],Base_ImportData_Field:[],Base_Import_Transform_Rule:[]},{pageId:'layout-fields',peer:{scenarioId:SOURCE_SCENE,dataSet:source}})
  const page=f.runtime
  f.nodes.setCurrentRowById('C1')
  const root=new ExcelPhysicalFieldDirectory({dataSet:f.ds,getPage:()=>page,viewId:'excelLayoutRootFields',recordId:()=> 'C1',allowView:false})
  const detail=new ExcelPhysicalFieldDirectory({dataSet:f.ds,getPage:()=>page,viewId:'excelLayoutDetailFields',recordId:()=> 'C2',allowView:false})
  try{
   await Promise.all([root.load(),detail.load()]);expect(root.ready).toBe(true);expect(detail.ready).toBe(true)
   expect(root.dataViewKey).toBe(`${SOURCE_SCENE}@Base_TblField@excelLayoutRootFields`)
   expect(detail.dataViewKey).toBe(`${SOURCE_SCENE}@Base_TblField@excelLayoutDetailFields`)
   expect(source.getView('Base_TblField','excelLayoutRootFields')!.rows.map(row=>row['enname'])).toEqual(['id','name'])
   expect(source.getView('Base_TblField','excelLayoutDetailFields')!.rows.map(row=>row['enname'])).toEqual(['other'])
   expect(f.nodes.currentRow?.['rowid']).toBe('C1')
   f.nodes.editRowById('C2',{table:'数据库一@table_one'});expect(detail.ready).toBe(false);expect(root.ready).toBe(true)
   expect(f.http.saves).toEqual([]);expect(http.saves).toEqual([])
  }finally{root.dispose();detail.dispose();page.dispose()}
 })
})

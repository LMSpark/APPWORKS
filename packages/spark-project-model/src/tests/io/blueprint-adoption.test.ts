import {describe, expect, it} from 'vitest'
import { ProjectBlueprint, planBlueprintRevisions, groupBlueprintChanges, planProjectBlueprintReplacement, selectBlueprintChanges,
  type ProjectBlueprintTreeData, type ProjectBlueprintTreeNodeData, type ProjectBlueprintReplacementPlan } from '../../index'

const projectId = 'project'
function node(nodeId: string, parentNodeId: string, order: number): ProjectBlueprintTreeNodeData {
  return { nodeId, parentNodeId, projectId, kind:'page', capability:{name:nodeId}, source:{},
    navigation:{title:nodeId,order,publishInMenu:false,showChildren:false,beginGroup:false} }
}
function root(children: ProjectBlueprintTreeNodeData[]): ProjectBlueprintTreeData {
  return {...node('root','',0),kind:'module',children}
}
function choose(plan:ProjectBlueprintReplacementPlan, ...accepted:string[]) {
  return plan.commands.map(command => ({
    command, decision:accepted.includes(command.nodeId) ? 'accept' as const : 'reject' as const,
  }))
}

describe('本次人工决定与重算后的蓝图', () => {
  const a = node('a','root',1), b = node('b','root',2)
  const before = root([a,b])
  const requested = [a,b].map(item => ({...item,capability:{name:'同名',description:'新说明'}}))
  const propose = () => planProjectBlueprintReplacement(before, requested, {projectId})

  it('依据原命令选择同名节点，决定次序不改变提交顺序，拒绝项留在原树', () => {
    const plan = propose()
    const selected = selectBlueprintChanges(before, plan, choose(plan,'b').reverse())
    expect(selected.commands.map(item => item.nodeId)).toEqual(['b'])
    expect(selected.expectedTree.children.map(item => item.capability.name)).toEqual(['a','同名'])
    expect(Object.isFrozen(selected.commands[0]?.fields)).toBe(true)
    expect(plan.commands).toHaveLength(2)
    expect(before.children[1]?.capability.name).toBe('b')
  })

  it('修订仅对原候选已列出的文字生效，拒绝夹带新字段和空名称', () => {
    const plan = propose()
    const command = plan.commands[0]!, other = plan.commands[1]!
    const reject = {command:other,decision:'reject'} as const
    const approved = selectBlueprintChanges(before,plan,[
      {command,decision:'revise',revision:{name:'人工版'}}, reject,
    ])
    expect(approved.commands[0]?.fields).toEqual({name:'人工版',memo:'新说明'})
    expect(approved.expectedTree.children[0]?.capability.name).toBe('人工版')
    expect(command.fields['name']).toBe('同名')
    for (const revision of [{name:' '},{name:'改名',prowid:'其他父级'}]) {
      expect(() => selectBlueprintChanges(before,plan,[{command,decision:'revise',revision},reject])).toThrow('修订字段')
    }
    const memoOnly = planProjectBlueprintReplacement(before,[{...a,capability:{name:'a',description:'候选'}},b],{projectId})
    expect(() => selectBlueprintChanges(before,memoOnly,[
      {command:memoOnly.commands[0]!,decision:'revise',revision:{name:'未送审名称'}},
    ])).toThrow('修订字段')
  })

  it('拒绝的新增不占同级位置，不借重排改写已批准的正式顺序值', () => {
    const plan = planProjectBlueprintReplacement(before,[a,b,node('x','root',8),node('y','root',9)],{projectId})
    const selected = selectBlueprintChanges(before,plan,choose(plan,'y'))
    expect(selected.commands).toMatchObject([{kind:'create',nodeId:'y',siblingIndex:2,fields:{FunOrderValue:9}}])
    expect(selected.expectedTree.children.map(item => item.nodeId)).toEqual(['a','b','y'])
  })

  it('漏项、重复项、旧候选同键、不同原树、全部拒绝均不能生成提交计划', () => {
    const plan = propose()
    const decisions = choose(plan,'a')
    for (const invalid of [decisions.slice(0,1),[decisions[0]!,decisions[0]!],choose(propose(),'a'),choose(plan)]) {
      expect(() => selectBlueprintChanges(before,plan,invalid)).toThrow()
    }
    const changed = root([{...a,capability:{name:'同名'}},b])
    expect(() => selectBlueprintChanges(changed,plan,decisions)).toThrow('未经确认')
    expect(() => selectBlueprintChanges({...before,projectId:'other'},plan,decisions)).toThrow('应用或根')
  })

  it('拒绝删除仍可独立更新其他叶子，已批准的删除不能混入提交', () => {
    const plan = planProjectBlueprintReplacement(before,[requested[1]!],{projectId})
    const selected = selectBlueprintChanges(before,plan,choose(plan,'b'))
    expect(selected.expectedTree.children.map(item => item.capability.name)).toEqual(['a','同名'])
    expect(() => selectBlueprintChanges(before,plan,choose(plan,'a','b'))).toThrow('不支持删除')
  })

  it('拒绝新增父级时不得带入子节点', () => {
    const parent = {...node('p','root',3),children:[node('c','p',1)]}
    const plan = planProjectBlueprintReplacement(before,[a,b,parent],{projectId})
    expect(() => selectBlueprintChanges(before,plan,choose(plan,'c'))).toThrow('父节点')
  })

  it('同级越过一条未变记录时只提交有正式排序差异的行', () => {
    const group={...b,children:[node('child','b',0)]}
    const current=root([a,group])
    const plan=planProjectBlueprintReplacement(current,[{...group,navigation:{...b.navigation!,order:0}},a],{projectId})
    expect(plan.commands).toMatchObject([{kind:'reorder',nodeId:'b',previousParentNodeId:'root',fields:{FunOrderValue:0}}])
    const approved=selectBlueprintChanges(current,plan,choose(plan,'b'))
    expect(approved.mode).toBe('position')
    expect(approved.expectedTree.children[0]?.children?.[0]?.nodeId).toBe('child')
    expect(()=>planProjectBlueprintReplacement(current,[group,a],{projectId})).toThrow('兄弟顺序')
  })

  it('原父节点允许更新和按正式位置插入。拒绝其文字时仍可独立采纳子项',()=>{
    const parent={...a,children:[node('old','a',10)]}
    const tree=root([parent])
    const candidate={...parent,capability:{name:'新名称'},children:[node('new','a',5),...parent.children]}
    const proposal=planProjectBlueprintReplacement(tree,[candidate],{projectId})
    const selected=selectBlueprintChanges(tree,proposal,choose(proposal,'a','new'))
    expect(selected.mode).toBe('content')
    expect(selected.commands).toMatchObject([{kind:'create',nodeId:'new',parentNodeId:'a',siblingIndex:0},{kind:'update',nodeId:'a',fields:{name:'新名称'}}])
    const add=selectBlueprintChanges(tree,proposal,choose(proposal,'new'))
    expect(add.expectedTree.children[0]?.capability.name).toBe('a')
    expect(add.commands.map(item=>item.nodeId)).toEqual(['new'])
  })

  it('新父没有原行新增许可，不能带子项。原模块也不能带整棵分支重挂',()=>{
    const parent={...a,children:[node('old','a',10)]}
    const proposal=planProjectBlueprintReplacement(root([]),[parent],{projectId})
    expect(()=>selectBlueprintChanges(root([]),proposal,choose(proposal,'a','old'))).toThrow('原父节点')
    const current=root([parent,b])
    const move=planProjectBlueprintReplacement(current,[{...b,children:[{...parent,parentNodeId:'b'}]}],{projectId})
    expect(()=>selectBlueprintChanges(current,move,choose(move,'a'))).toThrow('叶节点')
  })

  it('联动贯穿移动的来源、目标和下一次移动，保留独立修改的决定', () => {
    const source = {...a,children:[node('item','a',0),node('left','a',1)]}
    const target = {...b,children:[node('next','b',0),node('right','b',1)]}
    const third = node('c','root',3), independent = node('d','root',4)
    const current = root([source,target,third,independent])
    const plan = planProjectBlueprintReplacement(current,[
      {...source,children:[node('left','a',0)]},
      {...target,children:[node('item','b',0),node('right','b',2)]},
      {...third,children:[node('next','c',0)]},
      {...independent,capability:{name:'人工复核'}},
    ],{projectId})
    const groups = groupBlueprintChanges(plan.commands)
    expect(groups.map(group => group.map(item => item.nodeId))).toEqual([['left','item','right','next'],['d']])
    expect(() => selectBlueprintChanges(current,plan,choose(plan,'item','next','right'))).toThrow('共同决定')
    const approved = selectBlueprintChanges(current,plan,choose(plan,'left','item','right','next'))
    expect(approved.expectedTree.children[1]?.children?.map(item => item.nodeId)).toEqual(['item','right'])
    expect(approved.expectedTree.children[3]?.capability.name).toBe('d')
    const kept = selectBlueprintChanges(current,plan,choose(plan,'d'))
    expect(kept.commands.map(item => item.nodeId)).toEqual(['d'])
    expect(kept.expectedTree.children[0]?.children?.map(item => item.nodeId)).toEqual(['item','left'])
  })
})

describe('局部重生成只允许原选区文字',()=>{
  const child={...node('page','module',1),capability:{name:'同名',description:'人工子页'}}
  const moduleNode={...node('module','root',1),kind:'module' as const,children:[child]}
  const other={...node('other','root',2),capability:{name:'同名',description:'范围外人工说明'}}
  const original=root([moduleNode,other])
  const valid={nodeId:'module',memo:'新说明'}
  it('模块改说明保留人工子页、同名节点和显示配置，脚本结果不带整树',()=>{
    const plan=planBlueprintRevisions(original,['module'],{revisions:[valid]})
    expect(plan.commands).toMatchObject([{nodeId:'module',kind:'update',fields:{memo:'新说明'}}])
    expect(plan.expectedTree.children[0]?.children).toEqual([child])
    expect(plan.expectedTree.children[1]).toEqual(other)
    const project=new ProjectBlueprint({projectId})
    project.replaceBlueprintTree(original)
    expect(project.revisePlanningNodes({revisions:[valid]})).toEqual({nodeIds:['module']})
    expect(project.readBlueprintNodePlanningInput('module').requirement).toBe('新说明')
    expect(project.readBlueprintNodePlanningInput('page').requirement).toBe('人工子页')
    expect(original.children[0]?.capability.description).toBeUndefined()
  })
  it.each(['root','other','page','hidden',' module '])('拒绝越界或无效节点 %s',nodeId=>{
    expect(()=>planBlueprintRevisions(original,['module'],{revisions:[valid,{nodeId,memo:'错位'}]})).toThrow()
  })
  it('无效选区、空差异、重复项和夹带结构字段均不得生成计划',()=>{
    for(const ids of [[],['root'],['module','missing'],['module','module']]){
      expect(()=>planBlueprintRevisions(original,ids,{revisions:[valid]})).toThrow()
    }
    for(const revision of [valid,{...valid,prowid:'page'},{...valid,name:' '},{...valid,FunOrderValue:2}]){
      const revisions=revision===valid?[valid,valid]:[revision]
      expect(()=>planBlueprintRevisions(original,['module'],{revisions})).toThrow()
    }
    expect(()=>planBlueprintRevisions(original,['module'],{revisions:[{nodeId:'module',name:'module'}]})).toThrow()
  })
})

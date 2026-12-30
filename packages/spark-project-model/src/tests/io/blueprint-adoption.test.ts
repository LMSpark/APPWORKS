import {describe, expect, it} from 'vitest'
import { groupBlueprintChanges, planProjectBlueprintReplacement, selectBlueprintChanges,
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

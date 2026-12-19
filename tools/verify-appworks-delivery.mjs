import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {lstatSync, readFileSync, readdirSync} from 'node:fs';
import {join} from 'node:path';

import {blankObservations, checkObservations, deploymentFiles} from './appworks-observations.mjs';

// 原三项、整包和内存反例使用同一台账。只有整包校验通过才能作为资源对照来源。
function verifyBuild({packageRoot, revision, mode, print=console.log}) {
  assert(packageRoot && /^[0-9a-f]{40}$/u.test(revision) &&
    [undefined, '--full', '--self-test'].includes(mode), '用法：产物目录 完整产品提交 [--full | --self-test]');
  const ledger = readFileSync(new URL('../notes/data-space-retirement-ledger.md',import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const sections = ledger.split('<a id="appworks-build-digests"></a>\n\n');
  assert.equal(sections.length, 2, '台账应有且仅有一张构建指纹表');
  const table = sections[1].split('\n\n', 1)[0].split('\n');
  assert.equal(table[0], '| 产品提交 | 入口 HTML | 主模块路径 | 主模块 | ClassModel 清单 | 文件数 | 引用数 | 整包 |', '构建指纹列发生变化');
  const rows = table.slice(2).map(line =>
    line.split('|').slice(1, -1).map(field => field.trim().replace(/^\x60([^\x60]+)\x60$/u, '$1')));
  const matches = rows.filter(row => row[0] === revision);
  assert.equal(matches.length, 1, '指定产品提交未登记或存在多个构建，须先核对发布映射');
  const [record] = matches;
  const [, htmlHash, mainFile, jsHash, manifestHash, fileCount, referenceCount, referenceDigest] = record;
  assert(record.length === 8 && /^js\/index-[\w-]+\.js$/u.test(mainFile) &&
    [htmlHash, jsHash, manifestHash, referenceDigest].every(x => /^[0-9a-f]{64}$/u.test(x)) &&
    [fileCount, referenceCount].every(x => /^[1-9]\d*$/u.test(x)), '该版本的台账指纹不完整');
  const expected = [['index.html', htmlHash], [mainFile, jsHash], ['dts-class-model/manifest.json', manifestHash]];
  const paths = expected.map(([name]) => name);
  assert(lstatSync(packageRoot).isDirectory(), '产物根目录必须是普通目录');
  const originals = new Map(paths.map(name => {
    const parts = name.split('/');
    if (parts.length > 1) {
      const dir = lstatSync(join(packageRoot, parts[0]), {throwIfNoEntry: false});
      if (!dir) return [name, undefined];
      assert(dir.isDirectory(), '非普通目录 ' + parts[0]);
    }
    const file = join(packageRoot, name);
    const info = lstatSync(file, {throwIfNoEntry: false});
    if (info) assert(info.isFile(), '非普通产物文件 ' + name);
    return [name, info ? readFileSync(file) : undefined];
  }));
  print('对照产品提交 ' + revision);

  function digest(bytes) {
    return createHash('sha256').update(bytes).digest();
  }

  function compare(read) {
    return expected.map(([name, sha]) => {
      const bytes = read(name);
      if (bytes === undefined) return {name, status: 'missing'};
      return {name, status: digest(bytes).toString('hex') === sha ? 'match' : 'mismatch'};
    });
  }

  function listFiles(directory = '') {
    const items = readdirSync(join(packageRoot, directory), {withFileTypes: true});
    return items.flatMap(item => {
      const name = directory ? directory + '/' + item.name : item.name;
      if (item.isDirectory()) return listFiles(name);
      assert(item.isFile(), '非普通产物文件 ' + name);
      return [name];
    });
  }

  // 留存指纹按 Windows Path 的大小写无关、分段顺序排列，摘要仍使用原 POSIX 路径字节。
  function comparePaths(left, right) {
    const a = left.toLowerCase().split('/');
    const b = right.toLowerCase().split('/');
    for (let i = 0; i < Math.min(a.length, b.length); i++) {
      if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
    }
    return a.length - b.length;
  }

  function bundleDigest(assets) {
    const hash = createHash('sha256');
    for (const name of [...assets.keys()].sort(comparePaths)) {
      hash.update(name, 'utf8').update('\0').update(assets.get(name));
    }
    return hash.digest('hex');
  }

  const results = compare(name => originals.get(name));
  for (const {name, status} of results) print(name + ' ' + status);
  assert(results.every(result => result.status === 'match'), '缺文件或指纹不一致，待核对应部署版本');
  const html = originals.get('index.html').toString('utf8');
  const modules = [...html.matchAll(/<script\b[^>]*\bsrc="\/([^"]+)"/gu)].map(([, name]) => name);
  assert(modules.includes(mainFile), 'HTML 未引用登记的主模块');
  if (mode === undefined) print('入口三项匹配');

  if (mode !== undefined) {
    const names = listFiles();
    assert.equal(new Set(names.map(name => name.toLowerCase())).size, names.length, '大小写不唯一');
    assert.equal(names.length, Number(fileCount), '完整包文件数不一致');
    const assets = new Map(names.map(name => [name, digest(readFileSync(join(packageRoot, name)))]));
    const references = [...html.matchAll(/(?:src|href)="\/([^"]+)"/gu)].map(([, name]) => name);
    assert.equal(references.length, Number(referenceCount), 'HTML 入口引用数不一致');
    assert(references.every(name => assets.has(name)), 'HTML 引用缺失');
    assert.equal(bundleDigest(assets), referenceDigest, '完整包指纹不一致');
    print('整包匹配 ' + names.length + ' 文件，' + references.length + ' 个 HTML 引用');

    if (mode === '--self-test') {
      const absent = compare(name => name === 'index.html' ? undefined : originals.get(name));
      const mixed = compare(name => name === 'dts-class-model/manifest.json'
        ? Buffer.concat([originals.get(name), Buffer.from('\n')]) : originals.get(name));
      assert.equal(absent.find(result => result.name === 'index.html')?.status, 'missing');
      assert.equal(mixed.find(result => result.name === 'dts-class-model/manifest.json')?.status, 'mismatch');
      const fallback = compare(name => name === 'dts-class-model/manifest.json' ? originals.get('index.html') : originals.get(name));
      assert.equal(fallback.find(result => result.name === 'dts-class-model/manifest.json')?.status, 'mismatch');
      const lazy = names.find(name => name.startsWith('js/') && name.endsWith('.js') && !references.includes(name) && !paths.includes(name));
      assert(lazy && !references.includes(lazy) && !paths.includes(lazy), '缺少待测动态文件');
      const replacement = Buffer.concat([readFileSync(join(packageRoot, lazy)), Buffer.from('\n')]);
      const changed = new Map(assets).set(lazy, digest(replacement));
      assert(compare(name => name === lazy ? replacement : originals.get(name))
        .every(result => result.status === 'match'));
      assert.notEqual(bundleDigest(changed), referenceDigest);
      print('四项反例通过。清单返回入口 HTML 会被拒绝，替换非入口脚本也无法通过整包核对');
    }
    return {main:mainFile, files:new Map([...assets].map(([name,hash])=>[name,hash.toString('hex')])), references};
  }
}

function trustedBuild(packageRoot, revision) {
  return verifyBuild({packageRoot, revision, mode:'--full', print:()=>{}});
}

function writeTemplate(args) {
  const [,group,root,revision] = args;
  const templates = blankObservations();
  assert(args.length === 1 || (Object.hasOwn(templates,group) &&
    (args.length === 2 || (args.length === 4 && group === 'deployment'))));
  if (root !== undefined) {
    const files = deploymentFiles(trustedBuild(root,revision));
    const [blank] = templates.deployment.resources;
    templates.deployment.resources = files.map(file=>({...blank,file}));
  }
  console.log(JSON.stringify(group ? {[group]:templates[group]} : templates,null,2));
}

async function compareRecords(args) {
  const [,input,root] = args;
  assert(input && args.length <= 3);
  // 主仓可能仍链接到旧包。先核实解析能力，再读取材料，不让旧包按最后一个同名值判定授权。
  let parse;
  try {
    const {parseJsonDocument} = await import('@spark-appworks/spark-json-document');
    assert.throws(()=>parseJsonDocument('{"allowed":false,"allowed":true}'), /JSON 字段重复/u);
    parse = parseJsonDocument;
  } catch {
    console.error('请先在主仓运行 pnpm run build:packages，更新 JSON 文档包后再核对材料。');
    process.exitCode = 1;
    return;
  }
  const raw = readFileSync(input === '-' ? 0 : input,'utf8').replace(/^\uFEFF/u,'');
  const results = checkObservations(parse(raw), revision=>trustedBuild(root,revision));
  console.log(JSON.stringify({scope:'仅比对已送材料。来源、完整性、实际部署、授权和执行须另行核实',results},null,2));
  if (results.some(r=>r.status === 'blocked')) process.exitCode = 1;
  else if (results.some(r=>r.status === 'incomplete') || !results.some(r=>r.status === 'consistent')) process.exitCode = 2;
}

const args = process.argv.slice(2);
const [action,revision,mode] = args;
try {
  if (action === '--template') writeTemplate(args);
  else if (action === '--observations') await compareRecords(args);
  else {
    assert(args.length <= 3, '用法：产物目录 完整产品提交 [--full | --self-test]');
    verifyBuild({packageRoot:action,revision,mode});
  }
} catch (error) {
  // 脱敏材料不得原样回显，尤其是语法错误附近的片段、路径和自定义字段。
  if (action === '--observations') {
    const duplicate = /^JSON 字段重复，字符偏移 (\d+)$/u.exec(error.message);
    console.error(duplicate ? '材料字段重复，字符偏移 '+duplicate[1]+'。请先向来源方核对原件。'
      : '无法核对，请提供可读的 UTF-8 脱敏 JSON 文件或标准输入 -，按模板分组。');
  }
  else if (action === '--template') console.error('用法：--template [defaultApplication | workOrder | deployment [可信产物目录 完整产品提交]]，请先检查整包。');
  else console.error(error.message);
  process.exitCode = 1;
}

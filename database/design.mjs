import {readFileSync,writeFileSync,readdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {groups,suggested} from './metadata.mjs'

const source=name=>readFileSync(new URL(name,import.meta.url),'utf8').replaceAll('\r\n','\n')
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const java='../backend/src/main/java/com/qinghe/campus/'

// 本项目的控制器使用单一路径映射。联调测试同时比对 Spring 实际公开的 OpenAPI。
export function endpoints(){
  const routes=[]
  const publicPaths=['/api/config','/api/auth/demo','/api/auth/wechat-login','/api/admin/auth/login']
  for(const file of readdirSync(new URL(java,import.meta.url)).filter(f=>f.endsWith('.java')).sort()){
    const code=source(java+file)
    if(!code.includes('@RestController'))continue
    const prefix=code.match(/@RequestMapping\("([^"]+)"\)/)?.[1]||''
    for(const [,verb,suffix] of code.matchAll(/@(Get|Post|Put|Delete|Patch)Mapping(?:\("([^"]*)"\))?/g)){
      const path=prefix+(suffix||'')
      assert(path.startsWith('/api/'),file+' 路径缺失')
      const role=publicPaths.includes(path)?'公开':path.startsWith('/api/admin/')?'管理员':
        ['/api/auth/logout','/api/files/images/{id}'].includes(path)?'已登录':'用户'
      routes.push([verb.toUpperCase(),path,role,file])
    }
  }
  assert.equal(new Set(routes.map(([verb,path])=>verb+' '+path)).size,routes.length)
  return routes
}

function render(){
  const ddl=source('mysql/01-schema.sql')
  const dict=Object.assign({},...Object.values(groups))
  const tables=[...ddl.matchAll(/CREATE TABLE IF NOT EXISTS \x60(\w+)\x60 \(([\s\S]*?)\n\) ENGINE=InnoDB[^;]+;/g)]
  assert.deepEqual(tables.map(t=>t[1]).sort(),Object.keys(dict).sort())
  const links=[],models={}
  let fields=0
  for(const [sql,name,columns] of tables){
    const primary=columns.match(/PRIMARY KEY \(([^)]+)\)/)[1]
    const refs=[...columns.matchAll(/FOREIGN KEY \(\x60(\w+)\x60\) REFERENCES \x60(\w+)\x60 \(\x60(\w+)\x60\)/g)]
    for(const [,field,to,key] of refs)links.push({from:name,field,to,key})
    // 头像外键在 images 建好后添加，建表脚本可重复执行。
    const alter=ddl.match(/ALTER TABLE users ADD CONSTRAINT fk_users_avatar FOREIGN KEY \(avatar\) REFERENCES images\(id\)/)?.[0]
    if(name==='users'){
      assert(alter)
      links.push({from:name,field:'avatar',to:'images',key:'id'})
    }
    const lines=columns.split('\n').map(s=>s.trim().replace(/,$/,''))
    const body=lines.filter(s=>s.startsWith('\x60')).map(line=>{
      const [,field,type,rest,comment]=line.match(/^\x60(\w+)\x60 (\S+) (.*?)COMMENT '(.*)'$/)
      const fk=links.find(k=>k.from===name&&k.field===field)
      const kind=primary.includes('\x60'+field+'\x60')?'主键':rest.includes('NOT NULL')?'非空':'可空'
      const def=rest.match(/DEFAULT ('[^']*'|\S+)/)?.[1]??(rest.includes('AUTO_INCREMENT')?'自增':'—')
      fields++
      const target=fk?'<a href="#'+fk.to+'">'+fk.to+'.'+fk.key+'</a>':'—'
      return '<tr><td><code>'+field+'</code></td><td>'+esc(type)+'</td><td>'+kind+'</td><td><code>'+esc(def)+'</code></td><td>'+target+'</td><td>'+esc(comment)+'</td></tr>'
    }).join('')
    const keys=lines.filter(s=>/^(UNIQUE )?KEY /.test(s)).map(s=>'<li><code>'+esc(s)+'</code></li>').join('')
    models[name]={body,keys,sql:sql.slice(0,-1)+(name==='users'?';\n-- 图片表创建后添加\n'+alter:'')}
  }
  assert.equal(links.length,49)
  assert.equal(fields,[...ddl.matchAll(/^  \x60/gm)].length)
  const link=name=>'<a href="#'+name+'">'+dict[name]+' <code>'+name+'</code></a>'
  let nav='',sections=''
  for(const [group,entries] of Object.entries(groups)){
    nav+='<h4>'+group+'</h4>'
    for(const name of Object.keys(entries)){
      nav+=link(name)
      const {sql,body,keys}=models[name]
      const refs=links.filter(x=>x.to===name).map(x=>'<a href="#'+x.from+'">'+x.from+'.'+x.field+'</a>')
      sections+='<section id="'+name+'"><small>'+group+'　'+(suggested[name]?'需求 '+suggested[name]:'扩展表')+'</small><h2>'+dict[name]+'　<code>'+name+'</code></h2>'+
        '<div class="scroll"><table><thead><tr><th>字段</th><th>类型</th><th>约束</th><th>默认值</th><th>外键目标</th><th>业务含义与输入规则</th></tr></thead><tbody>'+body+'</tbody></table></div>'+
        (keys?'<h3>索引与唯一约束</h3><ul>'+keys+'</ul>':'')+
        (refs.length?'<p>引用本表的字段　'+refs.join('　')+'</p>':'')+
        '<details><summary>建表语句及检查约束</summary><pre>'+esc(sql)+';</pre></details></section>'
    }
  }
  const routes=endpoints()
  const api=routes.map(([verb,path,role,file])=>'<tr><td>'+verb+'</td><td><code>'+esc(path)+'</code></td><td>'+role+'</td><td>'+file+'</td></tr>').join('')
  const values={nav,api,sections,tables:tables.length,fields,links:links.length,routes:routes.length}
  const html=source('template.html').replace(/@@(\w+)@@/g,(_,key)=>{assert(Object.hasOwn(values,key));return values[key]})
  console.log('MySQL',tables.length,'张表',fields,'个字段',links.length,'条外键',routes.length,'个 HTTP 操作')
  return html
}
if(import.meta.main){
  const path='mysql/MySQL数据库设计.html'
  const html=render()
  if(process.argv.includes('--check')){
    if(html!==source(path))throw Error('数据库或接口已变更，请先执行 npm run db:design')
  }else writeFileSync(new URL(path,import.meta.url),html)
}

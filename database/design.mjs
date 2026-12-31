import {DatabaseSync} from 'node:sqlite'
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {groups,labels,overrides,suggested} from './metadata.mjs'
import {registerUsers} from '../server/users.mjs'
import {registerAdmin} from '../server/admin.mjs'
import {registerOrders} from '../server/orders.mjs'
import {registerPlatform} from '../server/platform.mjs'

const mysql=process.argv.includes('--mysql')
const source=name=>readFileSync(new URL(name,import.meta.url),'utf8')
// 共享逻辑字段和关联。MySQL 物理类型、索引、约束、建表语句直接读取 Navicat 安装脚本。
const physical=new Map()
if(mysql){
  const ddl=source('mysql/01-schema.sql')
  for(const m of ddl.matchAll(/CREATE TABLE IF NOT EXISTS .([a-z_]+). \([\s\S]*?ENGINE=InnoDB[^;]+;/g)){
    physical.set(m[1],m[0])
  }
}
const db=new DatabaseSync(':memory:')
db.exec(source('../server/schema.sql'))
const dict=Object.assign({},...Object.values(groups))
const tables=db.prepare("SELECT name,sql FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%'").all()
assert.deepEqual(tables.map(t=>t.name).sort(),Object.keys(dict).sort())
const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const links=[]
let n=0
const models={}
for(const {name,sql} of tables){
  const mysqlDDL=physical.get(name)
  if(mysql)assert(mysqlDDL,name+' 缺少 MySQL 建表语句')
  const fields=db.prepare('SELECT * FROM pragma_table_info(?)').all(name)
  const fks=db.prepare('SELECT * FROM pragma_foreign_key_list(?)').all(name)
  const indexes=db.prepare('SELECT * FROM pragma_index_list(?)').all(name)
  for(const key of fks)links.push({from:name,field:key.from,to:key.table})
  const body=fields.map(col=>{
    if(mysql){
      const line=mysqlDDL.split('\n').find(row=>row.trim().startsWith(String.fromCharCode(96)+col.name+String.fromCharCode(96)+' '))
      assert(line,name+'.'+col.name+' 缺少 MySQL 字段')
      col.type=line.trim().split(' ')[1]
      col.notnull=line.includes('NOT NULL')
      col.dflt_value=line.match(/ DEFAULT ([^ ]+)/)?.[1]??(line.includes('AUTO_INCREMENT')?'自增':null)
    }
    const fk=fks.find(f=>f.from===col.name)
    const meaning=overrides[name]?.[col.name]||labels[col.name]
    assert(meaning,name+'.'+col.name+' 缺少说明')
    n++
    const pk=col.pk?'主键':col.notnull?'非空':'可空'
    return '<tr><td><code>'+esc(col.name)+'</code></td><td>'+col.type+'</td><td>'+pk+'</td><td><code>'+esc(col.dflt_value??'—')+
      '</code></td><td>'+(fk?'<a href="#'+fk.table+'">'+fk.table+'.'+(fk.to||'id')+'</a>':'—')+'</td><td>'+esc(meaning)+'</td></tr>'
  }).join('')
  const keys=indexes.map(k=>{
    const cols=db.prepare('SELECT name,"desc" FROM pragma_index_xinfo(?) WHERE "key"=1 ORDER BY seqno').all(k.name)
    const ddl=db.prepare('SELECT sql FROM sqlite_schema WHERE type=? AND name=?').get('index',k.name)?.sql||''
    const condition=ddl.match(/ WHERE .+$/)?.[0]||''
    return '<li>'+(k.origin==='pk'?'主键':k.unique?'唯一':'索引')+' <code>'+esc(k.origin==='c'?k.name:'')+' ('+
      cols.map(c=>c.name+(c.desc?' DESC':'')).join(', ')+')'+esc(condition)+'</code></li>'
  }).join('')
  const myKeys=mysqlDDL?.split('\n').filter(line=>/^  (UNIQUE )?KEY /.test(line)).map(line=>'<li><code>'+esc(line.trim().replace(/,$/,''))+'</code></li>').join('')
  const mySql=mysqlDDL?.slice(0,-1)+(name==='users'?';\n-- 图片表创建后添加\nALTER TABLE users ADD CONSTRAINT fk_users_avatar FOREIGN KEY (avatar) REFERENCES images(id)':'')
  models[name]={sql:mysql?mySql:sql,body,keys:mysql?myKeys:keys}
}
db.close()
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
const routes=[['GET','/api/config','公开','app.mjs']]
for(const [module,register] of Object.entries({users:registerUsers,orders:registerOrders,admin:registerAdmin,platform:registerPlatform})){
  register((method,path,handler,role='user')=>routes.push([method,'/api'+path,({user:'用户',admin:'管理员',both:'已登录',public:'公开'})[role],module+'.mjs']))
}
assert.equal(new Set(routes.map(([m,p])=>m+p)).size,routes.length)
const api=routes.map(([m,p,r,f])=>'<tr><td>'+m+'</td><td><code>'+p+'</code></td><td>'+r+'</td><td>'+f+'</td></tr>').join('')
let template=source('template.html')
if(mysql)template=template.replaceAll('SQLite','MySQL 8.0').replace('MySQL 8.0 的 TEXT 本身不限制长度','MySQL 的字段长度和索引见各表建表语句').replace('数据库与后端接口设计','MySQL 数据库与后端接口设计').replace('V1.3','MySQL / InnoDB')
const values={nav,api,sections,tables:tables.length,fields:n,links:links.length,routes:routes.length}
const html=template.replace(/@@(\w+)@@/g,(_,k)=>{assert(Object.hasOwn(values,k));return values[k]})
writeFileSync(new URL(mysql?'mysql/MySQL数据库设计.html':'数据库设计.html',import.meta.url),html)
console.log('已生成数据库设计',tables.length,'张表',n,'个字段',links.length,'条外键',routes.length,'个接口')

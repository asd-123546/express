import {DatabaseSync,backup} from 'node:sqlite'
import {existsSync,mkdirSync} from 'node:fs'
import {join,basename} from 'node:path'
const file=process.argv[2]
if(!file||basename(file)!==file||!/^(demo|campus)-\d+(?:-[a-f0-9]{6})?\.sqlite$/.test(file))throw Error('请提供 backups 下的备份文件名')
const source=join('backups',file)
const target=join('data',file.split('-')[0]+'.sqlite')
if(!existsSync(source))throw Error('备份文件不存在')
if(['','-wal','-shm'].some(ext=>existsSync(target+ext)))throw Error('为保护现有数据，请先停止服务，另存原库及同名 -wal 和 -shm 文件，再重试')
const db=new DatabaseSync(source,{readOnly:true})
if(db.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')throw Error('备份完整性检查失败')
db.prepare('SELECT id FROM orders LIMIT 1').get()
mkdirSync('data',{recursive:true})
await backup(db,target)
db.close()
const restored=new DatabaseSync(target)
restored.exec('DELETE FROM sessions')
const result=restored.prepare('SELECT count(*) total FROM orders').get()
restored.close()
console.log('已恢复',target,'订单总数',result.total,'所有用户需重新登录')

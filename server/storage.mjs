import {DatabaseSync,backup} from 'node:sqlite'
import {mkdirSync,readFileSync,writeFileSync,unlinkSync,existsSync,readdirSync,statSync} from 'node:fs'
import {join} from 'node:path'
import {random,check} from './core.mjs'

async function externalize(db,id,bytes){
  const file=random()
  const folder=db.file+'.images'
  mkdirSync(folder,{recursive:true})
  writeFileSync(join(folder,file),bytes,{flag:'wx',mode:0o600})
  await db.add('image_files',{id,file})
  await db.update('images',id,{bytes:Buffer.alloc(0)})
}
export async function addImage(c,mime,bytes){
  const inline=c.db.dialect==='mysql'||c.db.file===':memory:'
  const id=await c.db.add('images',{owner:c.uid,mime,bytes:inline?bytes:Buffer.alloc(0),created:c.now})
  if(!inline)await externalize(c.db,id,bytes)
  return {id}
}
export async function imageBytes(db,image){
  if(image.bytes.length)return Buffer.from(image.bytes)
  const file=(await db.one('SELECT file FROM image_files WHERE id=?',image.id))?.file
  check(/^[0-9a-f]{64}$/.test(file),'图片文件不可用',404)
  return readFileSync(join(db.file+'.images',file))
}
export async function maintainImages(db){
  if(db.file===':memory:')return
  if(db.dialect!=='mysql'){
    for(const {id} of await db.all('SELECT id FROM images WHERE length(bytes)>0')){
      await externalize(db,id,(await db.one('SELECT bytes FROM images WHERE id=?',id)).bytes)
    }
  }
  const cutoff=Date.now()-86400000
  const unused=await db.all(`SELECT id FROM images WHERE created<? AND id NOT IN (
    SELECT avatar FROM users WHERE avatar IS NOT NULL UNION SELECT image FROM attachments
    UNION SELECT image FROM messages WHERE image IS NOT NULL UNION SELECT image FROM complaints WHERE image IS NOT NULL
    UNION SELECT image FROM applications WHERE image IS NOT NULL)`,cutoff)
  for(const row of unused){
    await db.run('DELETE FROM image_files WHERE id=?',row.id)
    await db.run('DELETE FROM images WHERE id=?',row.id)
  }
}
export async function removeOrphans(db){
  const folder=db.file+'.images'
  if(db.dialect==='mysql'||db.file===':memory:'||!existsSync(folder))return
  const keep=new Set((await db.all('SELECT file FROM image_files')).map(r=>r.file))
  for(const name of readdirSync(folder)){
    if(!/^[a-f0-9]{64}$/.test(name)||keep.has(name))continue
    const file=join(folder,name)
    if(statSync(file).mtimeMs<Date.now()-86400000)unlinkSync(file)
  }
}
// 备份内重新嵌入所有图片，恢复时由启动迁移重新分离。
export async function snapshot(sql,source,folder='backups'){
  mkdirSync(folder,{recursive:true})
  const name=(source.endsWith('demo.sqlite')?'demo':'campus')+'-'+Date.now()+'-'+random().slice(0,6)+'.sqlite'
  const dest=join(folder,name)
  await backup(sql,dest)
  const copy=new DatabaseSync(dest)
  try{
    copy.exec('PRAGMA journal_mode=DELETE; BEGIN IMMEDIATE')
    if(copy.prepare("SELECT name FROM sqlite_master WHERE name='image_files'").get()){
      for(const row of copy.prepare('SELECT * FROM image_files').all()){
        check(/^[a-f0-9]{64}$/.test(row.file))
        const data=readFileSync(join(source+'.images',row.file))
        copy.prepare('UPDATE images SET bytes=? WHERE id=?').run(data,row.id)
      }
      copy.exec('DELETE FROM image_files')
    }
    check(!copy.prepare('SELECT id FROM images WHERE length(bytes)=0').get(),'备份缺少图片')
    check(!copy.prepare('PRAGMA foreign_key_check').get()&&copy.prepare('PRAGMA integrity_check').get().integrity_check==='ok','备份校验失败')
    copy.exec('COMMIT')
  }catch(e){copy.close();unlinkSync(dest);throw e}
  copy.close()
  return {name}
}

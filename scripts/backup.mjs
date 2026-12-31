import {DatabaseSync} from 'node:sqlite'
import {snapshot} from '../server/storage.mjs'
const source='data/'+(process.argv.includes('--demo')?'demo':'campus')+'.sqlite'
const db=new DatabaseSync(source,{readOnly:true})
try{console.log('备份通过完整性检查',(await snapshot(db,source)).name)}finally{db.close()}

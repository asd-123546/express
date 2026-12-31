const {api,page,post,put,confirm}=require('../../utils/lib')
const path='/users/me/addresses'
const fresh={id:0,label:'宿舍',contact:'',phone:'',campus:'',area:'',building:'',room:'',detail:'',isDefault:false}
Page(page('address',{
  data:{...fresh,editing:false},
  async load(){this.setData({records:await api(path)})},
  edit(e){
    const a=this.data.records.find(x=>x.id===e.currentTarget.dataset.id)
    this.setData({...fresh,...(a||{}),editing:true})
  },
  close(){this.setData({editing:false})},
  save(){return this.run(async()=>{
    const obj={}
    for(const k of Object.keys(fresh))obj[k]=this.data[k]
    if(obj.id)await put(path+'/'+obj.id,obj)
    else await post(path,obj)
    this.close()
    await this.refresh()
  })},
  setDefault(e){return this.run(async()=>{await put(path+'/'+e.currentTarget.dataset.id+'/default');await this.refresh()})},
  remove(e){return this.run(async()=>{if(await confirm('确定删除该地址？')){await api(path+'/'+e.currentTarget.dataset.id,'DELETE');await this.refresh()}})}
}))

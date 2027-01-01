const {page,api,put,tip}=require('../../utils/lib')
Page(page('prefs',{
  data:{categories:[],index:0,campus:'',area:''},
  async load(seq){
    const [prefs,cats]=await Promise.all([api('/preferences'),api('/categories')])
    if(seq!==this.seq)return
    const categories=[{id:null,name:'按历史接单推荐'}].concat(cats)
    this.setData({categories,inactive:!!prefs.inactive,index:Math.max(0,categories.findIndex(x=>x.id===prefs.categoryId)),campus:prefs.campus||'',area:prefs.area||''})
  },
  submit(){return this.run(async()=>{
    const {categories,index,campus,area}=this.data
    await put('/preferences',{categoryId:categories[index].id,campus,area})
    this.setData({inactive:false})
    tip('偏好已保存')
  })}
}))

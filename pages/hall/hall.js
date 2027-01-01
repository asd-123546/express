const {api,order,page,query}=require('../../utils/lib')
Page(page('hall',{
  data:{expanded:null,rec:false,categories:[],categoryId:'',keyword:'',appliedKeyword:'',sort:'',sorts:['最新发布','最早发布','报酬最高','即将截止'],sortIndex:0,areas:['全部区域'],area:'',urgent:false},
  init(p){this.setData({rec:p.rec==='1'})},
  search(e){
    const value=e&&e.detail&&typeof e.detail.value==='string'?e.detail.value:this.data.keyword
    const keyword=value.trim()
    this.setData({keyword,appliedKeyword:keyword,records:[],pageNum:1,hasMore:false,total:0,expanded:null})
    return this.refresh()
  },
  async load(seq){
    const categories=await api('/categories')
    if(this.seq!==seq)return
    this.setData({categories:[{id:'',name:'全部'}].concat(categories)})
    await this.list(1,seq)
  },
  async list(pageNum,seq){
    const {rec,categoryId,appliedKeyword:keyword,sort,area,urgent}=this.data
    const res=await api('/orders'+(rec?'/recommendations':'')+'?'+query({pageNum,categoryId,keyword,sort,area,urgent:urgent?1:0}))
    if(seq!==this.seq)return
    this.savePage(res,order)
    this.setData({areas:['全部区域'].concat(res.areas),fallback:!!res.fallback,empty:res.blockedReason||(rec?'暂无匹配订单，请查看最新发布或完善个人资料':'暂时没有符合条件的订单')})
  },
  expand(e){
    const id=e.currentTarget.dataset.id
    this.setData({expanded:this.data.expanded===id?null:id})
  },
  filter(e){
    const {key,value}=e.currentTarget.dataset
    const i=Number(e.detail.value)
    const patch=key==='sort'?{sortIndex:i,sort:['','oldest','reward','deadline'][i]}:key==='area'?{area:i?this.data.areas[i]:''}:{[key]:value}
    this.setData({...patch,records:[],hasMore:false,total:0})
    return this.refresh()
  }
}))

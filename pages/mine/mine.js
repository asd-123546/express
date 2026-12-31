const {api,order,page,query,states}=require('../../utils/lib')
Page(page('mine',{
  data:{accepted:false,status:'',filters:[{id:'',name:'全部'}].concat(Object.keys(states).map(id=>({id,name:states[id]})))},
  init(p){this.setData({accepted:p.accepted==='1'})},
  load(seq){return this.list(1,seq)},
  async list(pageNum,seq){
    const {accepted,status}=this.data
    const result=await api('/orders/mine/'+(accepted?'accepted':'published')+'?'+query({pageNum,status}))
    if(seq!==this.seq)return
    const counts=result.counts
    this.setData({filters:this.data.filters.map(x=>({...x,count:x.id?counts[x.id]||0:Object.keys(counts).reduce((n,k)=>n+counts[k],0)}))})
    this.savePage(result,order)
  },
  filter(e){const d=e.currentTarget.dataset;this.setData({[d.key]:d.value,records:[],hasMore:false});this.refresh()}
}))

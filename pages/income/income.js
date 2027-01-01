const {api,page,fmt,date,yuan,query}=require('../../utils/lib')
Page(page('income',{
  data:{from:'',to:'',all:{},month:{}},
  async load(seq){
    const {from,to}=this.data
    if(from&&to&&from>to)throw Error('开始日期不能晚于结束日期')
    const {all,month,week,trend,categories}=await api('/users/me/income/summary')
    if(seq!==this.seq)return
    const days=[]
    for(let i=29;i>=0;i--){
      const label=date(Date.now()-i*86400000)
      days.push(trend.find(x=>x.label===label)||{label,amount:0})
    }
    const max=Math.max(1,...days.map(x=>x.amount))
    this.setData({all,month,week,totalMoney:yuan(all.amount),monthMoney:yuan(month.amount),weekMoney:yuan(week.amount),
      bars:days.map(x=>({label:x.label,money:yuan(x.amount),height:Math.round(x.amount*110/max)})),
      categories:categories.map(x=>({...x,money:yuan(x.amount),width:Math.round(100*x.amount/Math.max(1,month.amount))}))})
    await this.list(1,seq)
  },
  inspect(e){const bar=this.data.bars[e.currentTarget.dataset.index];this.setData({selected:bar.label+' '+bar.money})},
  async list(pageNum,seq){
    const {from,to}=this.data
    const result=await api('/users/me/income/records?'+query({pageNum,from,to}))
    if(seq===this.seq)this.savePage(result,x=>({...x,time:fmt(x.completed),money:yuan(x.amount)}))
  },
  resetRange(range){
    this.setData({...range,records:[],pageNum:1,hasMore:false,total:0})
    return this.refresh()
  },
  filterDate(e){return this.resetRange({[e.currentTarget.dataset.key]:e.detail.value})},
  clearDate(){return this.resetRange({from:'',to:''})}
}))

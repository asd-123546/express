const {page,api,post,upload,fmt,tip,confirm}=require('../../utils/lib')
Page(page('runner',{
  data:{person:{},editable:false,realName:'',student:'',college:'',phone:'',imageId:null},
  async load(seq){
    const [person,user]=await Promise.all([api('/runner'),api('/users/me')])
    if(seq!==this.seq)return
    const editable=['REJECTED','NONE'].includes(person.status)
    if(this.loaded!==person.id||!this.ready){
      this.ready=true
      this.loaded=person.id
      this.setData({realName:person.realName||'',student:person.student||'',college:person.college||'',phone:person.phone||user.phone,imageId:null})
    }
    this.setData({person,editable,when:fmt(person.created),handled:fmt(person.handled),
      title:({NONE:'申请成为跑腿员',PENDING:'等待审核',APPROVED:'已通过认证',REJECTED:'需补充材料'})[person.status]})
  },
  attach(){return this.run(async()=>{const imageId=await upload();if(imageId)this.setData({imageId})})},
  submit(){return this.run(async()=>{
    const {realName,student,college,phone,imageId}=this.data
    if(!imageId)return tip('请上传校园身份证明')
    if(!await confirm('提交认证申请？','管理员会核对本次填写的信息和证明图片。'))return
    await post('/runner',{realName,student,college,phone,image:imageId})
    await this.refresh()
    tip('已提交审核')
  })}
}))

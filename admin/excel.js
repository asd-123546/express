// 单工作表 XLSX，使用无压缩 ZIP。所有文本显式写入 inlineStr。
function workbook({header,rows}){
  const enc=new TextEncoder()
  const escape=x=>String(x??'').replace(/[&<>"']/g,s=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[s]))
  const sheet=[header,...rows].map((row,i)=>'<row r="'+(i+1)+'">'+row.map((x,j)=>{
    const ref=String.fromCharCode(65+j)+(i+1)
    return typeof x==='number'?'<c r="'+ref+'"><v>'+x+'</v></c>':'<c r="'+ref+'" t="inlineStr"><is><t xml:space="preserve">'+escape(x)+'</t></is></c>'
  }).join('')+'</row>').join('')
  const ns='http://schemas.openxmlformats.org/',rel=ns+'officeDocument/2006/relationships'
  const relationship=(target,type)=>'<Relationships xmlns="'+ns+'package/2006/relationships"><Relationship Id="rId1" Type="'+rel+'/'+type+'" Target="'+target+'"/></Relationships>'
  const files={
    '[Content_Types].xml':'<Types xmlns="'+ns+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    '_rels/.rels':relationship('xl/workbook.xml','officeDocument'),
    'xl/workbook.xml':'<workbook xmlns="'+ns+'spreadsheetml/2006/main" xmlns:r="'+rel+'"><sheets><sheet name="青禾报表" sheetId="1" r:id="rId1"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels':relationship('worksheets/sheet1.xml','worksheet'),
    'xl/worksheets/sheet1.xml':'<worksheet xmlns="'+ns+'spreadsheetml/2006/main"><cols><col min="1" max="'+header.length+'" width="24" customWidth="1"/></cols><sheetData>'+sheet+'</sheetData></worksheet>'
  }
  const u16=n=>new Uint8Array([n,n>>>8])
  const u32=n=>new Uint8Array([n,n>>>8,n>>>16,n>>>24])
  const local=[],index=[]
  let offset=0
  for(const [path,xml] of Object.entries(files)){
    const name=enc.encode(path),data=enc.encode(xml)
    let crc=-1
    for(const b of data){
      crc^=b
      for(let k=0;k<8;k++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)
    }
    const head=[u16(20),u16(0),u16(0),u16(0),u16(33),u32(~crc),u32(data.length),u32(data.length),u16(name.length),u16(0)]
    local.push(u32(0x04034b50),...head,name,data)
    index.push(u32(0x02014b50),u16(20),...head,u16(0),u16(0),u16(0),u32(0),u32(offset),name)
    offset+=30+name.length+data.length
  }
  const count=Object.keys(files).length,size=index.reduce((sum,b)=>sum+b.length,0)
  return new Blob([...local,...index,u32(0x06054b50),u32(0),u16(count),u16(count),u32(size),u32(offset),u16(0)],
    {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})
}
function downloadSheet(type,result){
  const link=document.createElement('a')
  link.href=URL.createObjectURL(workbook(result))
  link.download='青禾-'+({users:'用户',orders:'订单',income:'账单'})[type]+'-'+date(Date.now())+'.xlsx'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),10000)
}

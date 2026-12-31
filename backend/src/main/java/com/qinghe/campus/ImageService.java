package com.qinghe.campus;

import java.util.*;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import static com.qinghe.campus.Values.*;
import static com.qinghe.campus.WebConfig.*;
import java.io.ByteArrayInputStream;
import javax.imageio.ImageIO;

@RestController
@RequestMapping("/api/files/images")
@Transactional
class ImageService {
    private final Db db;
    ImageService(Db db){this.db=db;}
    static int own(Db db,int uid,Object value){
        int image=id(value);
        permit(db.one("SELECT id FROM images WHERE id=? AND owner=? AND NOT EXISTS(SELECT 1 FROM applications WHERE image=?) FOR UPDATE",image,uid,image)!=null);
        return image;
    }
    static String url(Map<String,Object> row){return "data:"+row.get("mime")+";base64,"+Base64.getEncoder().encodeToString((byte[])row.get("bytes"));}
    @PostMapping
    Object upload(@RequestBody Map<String,Object> b){
        String s=text(b,"data",4194304);
        byte[] bytes;
        try{bytes=Base64.getDecoder().decode(s);}catch(IllegalArgumentException e){throw new Failure(400,"图片数据无效");}
        check(bytes.length>32 && bytes.length<=3145728,"仅支持3MB以内图片");
        String head=HexFormat.of().formatHex(bytes,0,8),tail=HexFormat.of().formatHex(bytes,bytes.length-8,bytes.length);
        boolean png=head.equals("89504e470d0a1a0a")&&tail.equals("49454e44ae426082");
        check(png||head.startsWith("ffd8ff")&&tail.endsWith("ffd9"),"仅支持 JPG 和 PNG 图片");
        try(var stream=ImageIO.createImageInputStream(new ByteArrayInputStream(bytes))){
            var readers=ImageIO.getImageReaders(stream);
            check(readers.hasNext(),"图片格式无效");
            var reader=readers.next();
            try{reader.setInput(stream);check((long)reader.getWidth(0)*reader.getHeight(0)<=32000000,"图片分辨率过大");}
            finally{reader.dispose();}
        }catch(java.io.IOException e){throw new Failure(400,"图片数据无效");}
        return ok(map("id",db.insert("images",map("owner",uid(),"mime",png?"image/png":"image/jpeg","bytes",bytes,"created",System.currentTimeMillis()))));
    }
    @GetMapping("/{id}")
    Object get(@PathVariable int id,@RequestParam Map<String,String> q){
        var image=db.get("SELECT * FROM images WHERE id=?",id);
        if(admin()){
            int order=id(q.get("orderId"));
            String reason=text(q,"reason",200);
            permit(db.one("""
                SELECT id FROM attachments WHERE image=? AND orderId=? UNION ALL SELECT id FROM messages WHERE image=? AND orderId=?
                UNION ALL SELECT id FROM complaints WHERE image=? AND orderId=?
                """,id,order,id,order,id,order)!=null);
            db.audit(uid(),"查阅图片","orders",order,"图片 "+id+" "+reason);
        }else if(uid()!=num(image.get("owner"))){
            permit(db.one("""
                SELECT o.id FROM orders o JOIN (
                  SELECT orderId,round FROM attachments WHERE image=? AND id NOT IN (SELECT id FROM removed_proofs)
                  UNION ALL SELECT orderId,round FROM messages WHERE image=?
                ) m ON m.orderId=o.id AND m.round=o.round WHERE (o.publisherId=? OR o.runnerId=?) AND o.runnerId IS NOT NULL
                """,id,id,uid(),uid())!=null);
        }
        return ok(map("url",url(image)));
    }
}

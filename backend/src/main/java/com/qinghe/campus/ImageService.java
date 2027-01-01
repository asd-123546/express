package com.qinghe.campus;

import java.util.*;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import static com.qinghe.campus.Values.*;
import static com.qinghe.campus.WebConfig.*;
import org.springframework.beans.factory.annotation.Value;

@RestController
@RequestMapping("/api/files/images")
@Transactional
class ImageService {
    private final Db db;
    @Value("${campus.upload.per-minute:12}") int perMinute;
    @Value("${campus.upload.daily-bytes:67108864}") long dailyBytes;
    @Value("${campus.upload.stored-bytes:536870912}") long storedBytes;
    private static final org.slf4j.Logger log=org.slf4j.LoggerFactory.getLogger(ImageService.class);

    ImageService(Db db){this.db=db;}
    static int own(Db db,int uid,Object value){
        int image=id(value);
        permit(db.one("SELECT id FROM images WHERE id=? AND owner=? AND NOT EXISTS(SELECT 1 FROM applications WHERE image=?) FOR UPDATE",image,uid,image)!=null);
        return image;
    }
    static String url(Map<String,Object> row){return "data:"+row.get("mime")+";base64,"+Base64.getEncoder().encodeToString((byte[])row.get("bytes"));}
    void checkQuota(long recent,long daily,long stored,int size){
        if(recent>=perMinute)throw new Failure(429,"上传过于频繁，请稍后再试");
        if(daily+size>dailyBytes)throw new Failure(429,"近24小时上传容量已达上限");
        if(stored+size>storedBytes)throw new Failure(429,"图片存储容量已满，请联系管理员");
    }

    @PostMapping
    Object upload(@RequestBody Map<String,Object> b){
        String s=text(b,"data",4194304);
        byte[] bytes;
        try{bytes=Base64.getDecoder().decode(s);}catch(IllegalArgumentException e){throw new Failure(400,"图片数据无效");}
        check(bytes.length>32 && bytes.length<=ImageSanitizer.MAX_BYTES,"仅支持3MB以内图片");
        String head=HexFormat.of().formatHex(bytes,0,8),tail=HexFormat.of().formatHex(bytes,bytes.length-8,bytes.length);
        boolean png=head.equals("89504e470d0a1a0a")&&tail.equals("49454e44ae426082");
        check(png||head.startsWith("ffd8ff")&&tail.endsWith("ffd9"),"仅支持 JPG 和 PNG 图片");
        int owner=uid();
        // 按用户串行核对已入库的图片，即使并发提交也不能越过配额。
        db.get("SELECT id FROM users WHERE id=? FOR UPDATE",owner);
        long now=System.currentTimeMillis();
        var usage=db.get("""
            SELECT COUNT(CASE WHEN created>? THEN 1 END) AS recentCount,
              COALESCE(SUM(CASE WHEN created>? THEN OCTET_LENGTH(bytes) ELSE 0 END),0) AS dailyTotal,
              COALESCE(SUM(OCTET_LENGTH(bytes)),0) AS storedTotal FROM images WHERE owner=?
            """,now-60000L,now-86400000L,owner);
        long recent=millis(usage.get("recentCount")),daily=millis(usage.get("dailyTotal")),stored=millis(usage.get("storedTotal"));
        checkQuota(recent,daily,stored,1);
        byte[] clean=ImageSanitizer.encode(bytes,png);
        checkQuota(recent,daily,stored,clean.length);
        if(stored<storedBytes*0.8&&stored+clean.length>=storedBytes*0.8)
            log.warn("图片空间达到账号配额的 80% account={}",owner);
        return ok(map("id",db.insert("images",map("owner",owner,"mime",png?"image/png":"image/jpeg","bytes",clean,"created",System.currentTimeMillis()))));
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

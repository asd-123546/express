package com.qinghe.campus;

import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static com.qinghe.campus.Values.*;
import org.springframework.scheduling.annotation.Scheduled;

@Service
class PolicyService {
    private final Db db;
    private final CampusMapper mapper;
    PolicyService(Db db,CampusMapper mapper){this.db=db;this.mapper=mapper;}
    static final Map<String,Object> DEFAULTS=map("region",30,"preference",25,"time",20,"reward",15,"fresh",10,"cap",5,"startMinutes",30,"confirmMinutes",1440);
    Map<String,Object> settings(){
        var row=db.one("SELECT value FROM settings WHERE id=1");
        return row==null?new LinkedHashMap<>(DEFAULTS):object(row.get("value"));
    }
    Map<String,Object> preference(int uid){
        // 停用时保留用户原始设置，仅向展示和评分提供有效偏好。
        var row=db.one("""
            SELECT p.id,p.campus,p.area,c.id categoryId,
                   (p.categoryId IS NOT NULL AND c.id IS NULL) AS inactive
            FROM preferences p LEFT JOIN categories c ON c.id=p.categoryId AND c.enabled=1
            WHERE p.id=?
            """,uid);
        return row==null?map():row;
    }
    Map<String,Object> identity(int uid){
        int balance=Objects.requireNonNullElse(mapper.balance(uid),80);
        String v=Objects.requireNonNullElse(mapper.verification(uid),"NONE");
        int cap=balance<60?0:balance<80?1:num(settings().get("cap"));
        String grade=balance>=90?"优秀":balance>=80?"正常":balance>=60?"限制接单":"暂停接单";
        return map("balance",balance,"verification",v,"cap",cap,"grade",grade);
    }
    void eligible(Map<String,Object> user){
        int uid=num(user.get("id"));
        permit(num(user.get("enabled"))==1);
        check(!"".equals(user.get("phone")),"请先在个人资料中补充手机号");
        var info=identity(uid);
        if(!info.get("verification").equals("APPROVED"))throw new Failure(403,
                info.get("verification").equals("PENDING")?"跑腿员认证审核中，审核通过后可接单":"请先到我的页面完成跑腿员认证");
        int cap=num(info.get("cap"));
        if(cap==0)throw new Failure(403,"信用分低于 60，暂时无法接单，可在信用记录中申诉");
        check(mapper.active(uid)<cap,"当前最多可同时接 "+cap+" 单，请先完成已有订单");
    }
    void change(int uid,int order,String rule,String ref,int amount,String reason,Integer admin){
        found(mapper.lockUser(uid));
        int old=Objects.requireNonNullElse(mapper.balance(uid),80);
        int balance=Math.min(100,Math.max(0,old+amount));
        db.insert("credits",map("userId",uid,"orderId",order,"rule",rule,"ref",ref,"delta",balance-old,
            "balance",balance,"reason",reason,"created",System.currentTimeMillis(),"adminId",admin));
        if(admin!=null)db.audit(admin,"信用调整","orders",order,"用户 "+uid+" "+old+" → "+balance+" "+reason);
        db.note(uid,"CREDIT","信用分更新",reason+"，当前 "+balance+" 分",null,null);
    }
    void distribute(long now){
        for(var a:db.all("SELECT id,title FROM announcements WHERE notified=0 AND "+LIVE+" FOR UPDATE",now,now)){
            db.run("""
                INSERT INTO notifications(userId,announcementId,type,title,content,created)
                SELECT id,?,'ANNOUNCEMENT','校园公告',?,? FROM users WHERE enabled=1
                ON DUPLICATE KEY UPDATE content=?,created=?,readAt=NULL
                """,a.get("id"),a.get("title"),now,a.get("title"),now);
            db.run("UPDATE announcements SET notified=1 WHERE id=?",a.get("id"));
        }
    }
    @Scheduled(initialDelay=3000,fixedDelayString="${campus.sweep-ms:30000}") @Transactional
    public void sweep(){
        long now=System.currentTimeMillis();
        distribute(now);
        var s=settings();
        var due=db.all("""
            SELECT id,round,publisherId,runnerId,no,status FROM orders WHERE (status='PENDING' AND expected<=?) OR (
              ((status='ACCEPTED' AND (updated<=? OR expected<=?)) OR (status='IN_PROGRESS' AND expected<=?) OR (status='WAIT_CONFIRM' AND updated<=?))
              AND NOT EXISTS (SELECT 1 FROM alerts WHERE orderId=orders.id AND round=orders.round AND stage=orders.status))
            ORDER BY id LIMIT 200 FOR UPDATE SKIP LOCKED
            """,now,now-num(s.get("startMinutes"))*60000L,now,now,now-num(s.get("confirmMinutes"))*60000L);
        for(var o:due)alert(o,now);
    }
    void alert(Map<String,Object> o,long now){
        int id=num(o.get("id"));
        String before=(String)o.get("status"),after=before;
        String title=switch(before){
            case "PENDING"->"逾期无人接单，订单已过期";
            case "ACCEPTED"->"订单长时间未开始或已到期，请联系对方";
            case "IN_PROGRESS"->"已超过期望送达时间，请沟通进度";
            default->"交付待确认，请核实订单";
        };
        if(before.equals("PENDING")){
            after="EXPIRED";
            db.run("UPDATE orders SET status='EXPIRED',updated=? WHERE id=?",now,id);
            o.put("status",after);o.put("updated",now);
        }else db.run("INSERT INTO alerts(orderId,round,runnerId,stage,created) VALUES(?,?,?,?,?)",id,o.get("round"),o.get("runnerId"),before,now);
        db.run("INSERT INTO events(orderId,actor,role,previous,status,title,created) VALUES(?,0,'SYSTEM',?,?,?,?)",id,before,after,title,now);
        for(String key:List.of("publisherId","runnerId"))if(o.get(key)!=null)db.note(num(o.get(key)),"ORDER",title,"订单 "+o.get("no"),id,null);
    }
    @Scheduled(initialDelay=3600000,fixedDelay=3600000) @Transactional
    public void cleanImages(){
        db.run("""
            DELETE FROM images WHERE created<? AND id NOT IN (
             SELECT avatar FROM users WHERE avatar IS NOT NULL UNION SELECT image FROM attachments
             UNION SELECT image FROM messages WHERE image IS NOT NULL UNION SELECT image FROM complaints WHERE image IS NOT NULL
             UNION SELECT image FROM applications WHERE image IS NOT NULL UNION SELECT id FROM image_files)
            LIMIT 100
            """,System.currentTimeMillis()-86400000L);
    }
}

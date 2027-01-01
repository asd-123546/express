package com.qinghe.campus;

import java.util.*;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import static com.qinghe.campus.Values.*;
import static com.qinghe.campus.WebConfig.uid;
import java.time.*;
import java.time.temporal.TemporalAdjusters;

@RestController
@RequestMapping("/api")
@Transactional
class ProfileController {
    private final Db db;
    private final PolicyService policy;
    private final CampusMapper mapper;
    ProfileController(Db db,PolicyService policy,CampusMapper mapper){this.db=db;this.policy=policy;this.mapper=mapper;}

    @GetMapping("/users/me")
    Object profile(){
        var me=db.get("SELECT "+USER_FIELDS+" FROM users WHERE id=?",uid());
        me.putAll(policy.identity(uid()));
        me.put("canViewIncome",canViewIncome());
        me.put("metrics",db.get("SELECT COUNT(*) total,COALESCE(SUM(status='COMPLETED'),0) completed FROM orders WHERE runnerId=?",uid()));
        return ok(me);
    }
    @PutMapping("/users/me")
    Object save(@RequestBody Map<String,Object> b){
        var row=map("nickname",text(b,"nickname",30),"phone",phone(b.get("phone")),"campus",opt(b,"campus",40),
            "area",opt(b,"area",40),"updated",System.currentTimeMillis());
        if(b.get("avatar")!=null)row.put("avatar",ImageService.own(db,uid(),b.get("avatar")));
        db.update("users",uid(),row);
        return ok(db.get("SELECT "+USER_FIELDS+" FROM users WHERE id=?",uid()));
    }
    @GetMapping("/categories")
    Object categories(){return ok(db.all("SELECT * FROM categories WHERE enabled=1 ORDER BY sort,id"));}
    @GetMapping("/users/me/addresses")
    Object addresses(){return ok(db.all("SELECT * FROM addresses WHERE userId=? ORDER BY isDefault DESC,updated DESC",uid()));}
    @PostMapping("/users/me/addresses")
    Object add(@RequestBody Map<String,Object> b){return saveAddress(0,b);}
    @PutMapping("/users/me/addresses/{id}")
    Object edit(@PathVariable int id,@RequestBody Map<String,Object> b){return saveAddress(id(id),b);}
    private Object saveAddress(int id,Map<String,Object> b){
        mapper.lockUser(uid());
        var old=id==0?map():db.get("SELECT * FROM addresses WHERE id=? AND userId=? FOR UPDATE",id,uid());
        int def=flag(b.getOrDefault("isDefault",old.getOrDefault("isDefault",0)));
        if(def==1)db.run("UPDATE addresses SET isDefault=0 WHERE userId=?",uid());
        var row=map("userId",uid(),"isDefault",def,"label",text(b,"label",20),"contact",contact(b.get("contact")),
            "phone",phone(b.get("phone")),"campus",opt(b,"campus",40),"area",opt(b,"area",40),
            "building",opt(b,"building",80),"room",opt(b,"room",30),"detail",text(b,"detail",150),
            "updated",Math.max(System.currentTimeMillis(),millis(old.get("updated"))+1));
        if(id==0)id=db.insert("addresses",row);else db.update("addresses",id,row);
        return ok(map("id",id));
    }
    @DeleteMapping("/users/me/addresses/{id}")
    Object remove(@PathVariable int id){
        if(db.run("DELETE FROM addresses WHERE id=? AND userId=?",id,uid())==0)throw new Failure(404,"地址不存在");
        return ok(null);
    }
    @PutMapping("/users/me/addresses/{id}/default")
    Object setDefault(@PathVariable int id){
        mapper.lockUser(uid());
        db.get("SELECT id FROM addresses WHERE id=? AND userId=?",id,uid());
        db.run("UPDATE addresses SET isDefault=0 WHERE userId=?",uid());
        db.run("UPDATE addresses SET isDefault=1 WHERE id=? AND userId=?",id,uid());
        return ok(null);
    }
    @GetMapping("/users/me/notifications")
    Object inbox(@RequestParam Map<String,String> q){
        String filter=switch(q.getOrDefault("group","")){
            case "order"->" AND type IN ('MESSAGE','ORDER','COMPLAINT')";
            case "system"->" AND type NOT IN ('MESSAGE','ORDER','COMPLAINT','ANNOUNCEMENT')";
            case "announcement"->" AND type='ANNOUNCEMENT'";
            default->"";
        };
        if("1".equals(q.get("unread")))filter+=" AND readAt IS NULL";
        return ok(db.page(q,"SELECT *, (SELECT round FROM message_rounds WHERE id=notifications.id) round FROM notifications WHERE userId=?"+filter,
            "created DESC,id DESC",uid()));
    }
    @GetMapping("/users/me/notifications/{id}")
    Object notification(@PathVariable int id){
        return ok(db.get("""
            SELECT n.id,n.type,n.title,n.content,n.orderId,n.announcementId,n.complaintId,n.created,n.readAt,m.round
            FROM notifications n LEFT JOIN message_rounds m ON m.id=n.id
            WHERE n.id=? AND n.userId=?
            """,id,uid()));
    }
    @GetMapping("/users/me/notifications/unread-count")
    Object unread(){return ok(db.get("SELECT count(*) count FROM notifications WHERE userId=? AND readAt IS NULL",uid()));}
    @PutMapping("/users/me/notifications/{id}/read")
    Object read(@PathVariable int id){
        if(db.run("UPDATE notifications SET readAt=COALESCE(readAt,?) WHERE id=? AND userId=?",System.currentTimeMillis(),id,uid())==0)
            throw new Failure(404,"通知不存在");
        return ok(null);
    }
    private boolean canViewIncome(){
        // 已产生的历史账单不因认证状态变化而丢失。
        return "APPROVED".equals(mapper.verification(uid()))||
                db.one("SELECT id FROM income WHERE runnerId=? LIMIT 1",uid())!=null;
    }
    private void guard(Map<String,String> q){
        if(!canViewIncome())throw new Failure(403,"通过跑腿员认证后可查看收入账单");
        for(String k:List.of("runnerId","userId"))if(q.containsKey(k))permit(id(q.get(k))==uid());
    }
    @GetMapping("/users/me/income/summary")
    Object income(@RequestParam Map<String,String> q){
        guard(q);
        LocalDate today=LocalDate.now(ZONE);
        long month=start(today.withDayOfMonth(1)),week=start(today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)));
        String where=" FROM income WHERE runnerId=? AND status='VALID' AND completed>=?";
        String total="SELECT count(*) count,coalesce(sum(amount),0) amount"+where;
        String group=" label,count(*) count,coalesce(sum(amount),0) amount"+where+" GROUP BY label ORDER BY label";
        return ok(map("all",db.get(total,uid(),0),"month",db.get(total,uid(),month),"week",db.get(total,uid(),week),
            "categories",db.all("SELECT category"+group,uid(),month),
            "trend",db.all("SELECT DATE_FORMAT(FROM_UNIXTIME(completed/1000),'%Y-%m-%d')"+group,uid(),start(today.minusDays(29)))));
    }
    @GetMapping("/users/me/income/records")
    Object records(@RequestParam Map<String,String> q){
        guard(q);var d=dates(q);
        return ok(db.page(q,"SELECT * FROM income WHERE runnerId=? AND completed>=? AND completed<?","completed DESC,id DESC",uid(),d.from(),d.to()));
    }
    @GetMapping("/users/me/income/records/{id}")
    Object record(@PathVariable int id,@RequestParam Map<String,String> q){
        guard(q);
        return ok(db.get("SELECT * FROM income WHERE runnerId=? AND id=?",uid(),id));
    }
    @GetMapping("/announcements")
    Object announcements(@RequestParam Map<String,String> q){
        long now=System.currentTimeMillis();var d=dates(q);
        String sql="SELECT id,title,category,top,publishAt,expireAt FROM announcements WHERE "+LIVE+" AND publishAt>=? AND publishAt<?";
        List<Object> args=new ArrayList<>(List.of(now,now,d.from(),d.to()));
        if(!opt(q,"category",20).isBlank()){sql+=" AND category=?";args.add(q.get("category"));}
        return ok(db.page(q,sql,"top DESC,publishAt DESC,id DESC",args.toArray()));
    }
    @GetMapping("/announcements/{id}")
    Object notice(@PathVariable int id){
        long now=System.currentTimeMillis();
        var notice=db.one("SELECT title,content,category,top,publishAt,expireAt,'青禾校园服务中心' source FROM announcements WHERE id=? AND "+LIVE,id,now,now);
        if(notice==null)throw new Failure(404,"公告已下线、已过期或暂不可查看");
        return ok(notice);
    }
}

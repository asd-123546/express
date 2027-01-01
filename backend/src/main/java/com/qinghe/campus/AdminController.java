package com.qinghe.campus;

import java.util.*;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import static com.qinghe.campus.Values.*;
import static com.qinghe.campus.WebConfig.uid;
import static com.qinghe.campus.OrderService.SUMMARY;

@RestController
@RequestMapping("/api/admin")
@Transactional
class AdminController {
    private final Db db;
    private final OrderService orders;
    private final PolicyService policy;
    AdminController(Db db,OrderService orders,PolicyService policy){this.db=db;this.orders=orders;this.policy=policy;}

    private Object table(Map<String,String> q,String base,String filters,String search,String clock,String sort){
        return ok(queryPage(q,base,filters,search,clock,sort));
    }
    private Map<String,Object> queryPage(Map<String,String> q,String base,String filters,String search,String clock,String sort){
        var sql=new StringBuilder(base+" WHERE 1=1");
        List<Object> args=new ArrayList<>();
        for(String key:filters.split(","))if(!opt(q,key,60).isEmpty()){
            sql.append(" AND ").append(key).append("=?");args.add(q.get(key));
        }
        if(!opt(q,"keyword",100).isEmpty()){
            var words=new StringJoiner(" OR "," AND (",")");
            for(String key:search.split(",")){words.add("instr("+key+",?)>0");args.add(q.get("keyword").strip());}
            sql.append(words);
        }
        if(!opt(q,"from",10).isBlank()||!opt(q,"to",10).isBlank()){
            var d=dates(q);
            sql.append(" AND "+clock+">=? AND "+clock+"<?");args.add(d.from());args.add(d.to());
        }
        return db.page(q,sql.toString(),sort,args.toArray());
    }
    @GetMapping("/users")
    Object users(@RequestParam Map<String,String> q){
        return table(q,"SELECT "+PUBLIC_USER+" FROM users","enabled,id","nickname,id","created","id DESC");
    }
    @GetMapping("/users/{id}")
    Object user(@PathVariable int id){
        var r=db.get("SELECT "+PUBLIC_USER+" FROM users WHERE id=?",id);
        r.putAll(policy.identity(id));return ok(r);
    }
    @PutMapping("/{kind:users|categories}/{id}/status")
    Object toggle(@PathVariable String kind,@PathVariable int id,@RequestBody Map<String,Object> b){
        String table=kind.equals("users")?"users":"categories";
        int enabled=flag(b.get("enabled"));
        var row=db.get("SELECT enabled FROM "+table+" WHERE id=? FOR UPDATE",id);
        db.run("UPDATE "+table+" SET enabled=?,updated=? WHERE id=?",enabled,System.currentTimeMillis(),id);
        if(enabled==0&&table.equals("users"))db.run("DELETE FROM sessions WHERE role='user' AND account=?",id);
        db.audit(uid(),enabled==1?"启用":"停用",table,id,row.get("enabled")+" → "+enabled);
        return ok(null);
    }
    @GetMapping("/categories")
    Object categories(){return ok(db.all("SELECT * FROM categories ORDER BY sort,id"));}
    @PostMapping("/categories")
    Object addCategory(@RequestBody Map<String,Object> b){return category(0,b);}
    @PutMapping("/categories/{id}")
    Object editCategory(@PathVariable int id,@RequestBody Map<String,Object> b){return category(id(id),b);}
    private Object category(int id,Map<String,Object> b){
        long now=System.currentTimeMillis();
        var row=map("name",text(b,"name",20),"description",opt(b,"description",200),
            "sort",integer(b.getOrDefault("sort",0),0,9999),"updated",now);
        boolean fresh=id==0;
        if(fresh){
            String code=text(b,"code",30);check(code.matches("[A-Z][A-Z0-9_]*"),"分类编码请使用大写字母、数字和下划线");
            row.putAll(map("code",code,"scene",choice(b.get("scene"),"EXPRESS","PURCHASE","DELIVERY"),"created",now));
            id=db.insert("categories",row);
        }else db.update("categories",id,row);
        db.audit(uid(),fresh?"新增分类":"编辑分类","categories",id,row.get("name").toString());
        return ok(map("id",id));
    }
    @GetMapping("/orders")
    Object list(@RequestParam Map<String,String> q){
        var result=queryPage(q,"SELECT "+SUMMARY+",publisherId,runnerId FROM orders","publisherId,runnerId,categoryId,status","no,title","created","created DESC,id DESC");
        OrderService.redactPage(result);
        return ok(result);
    }
    @GetMapping("/orders/{id}")
    Object detail(@PathVariable int id){
        var o=db.get("SELECT * FROM orders WHERE id=?",id);
        var extra=object(o.get("extra"));extra.remove("code");
        OrderService.redactHistory(o);
        o.remove("requestId");o.remove("phone");o.remove("contact");
        o.putAll(map("extra",extra,"timeline",orders.timeline(id),"evaluation",db.one("SELECT * FROM evaluations WHERE orderId=?",id),
            "people",db.all("SELECT "+PUBLIC_USER+" FROM users WHERE id IN (?,?)",o.get("publisherId"),o.get("runnerId"))));
        return ok(o);
    }
    @PostMapping("/orders/{id}/handle")
    Object handle(@PathVariable int id,@RequestBody Map<String,Object> b){return ok(orders.transition(uid(),id,b,text(b,"action",20),true));}
    @PutMapping("/orders/{id}/evaluation")
    Object evaluation(@PathVariable int id,@RequestBody Map<String,Object> b){
        int hidden=flag(b.get("hidden"));String reason=text(b,"reason",200);
        if(db.run("UPDATE evaluations SET hidden=? WHERE orderId=?",hidden,id)==0)throw new Failure(404,"评价不存在");
        db.audit(uid(),hidden==1?"隐藏评价":"恢复评价","orders",id,reason);return ok(null);
    }
    @PostMapping("/orders/{id}/review")
    Object review(@PathVariable int id,@RequestParam Map<String,String> q,@RequestBody Map<String,Object> b){
        int current=num(db.get("SELECT round FROM orders WHERE id=?",id).get("round"));
        int round=b.get("round")==null?current:integer(b.get("round"),0,current);
        db.audit(uid(),"查阅订单沟通和凭证","orders",id,"轮次 "+round+" "+text(b,"reason",200));
        return ok(map("messages",db.page(q,"SELECT * FROM messages WHERE orderId=? AND round=?","id DESC",id,round),
            "proofs",db.all("SELECT *,id IN(SELECT id FROM removed_proofs) removed FROM attachments WHERE orderId=? AND round=?",id,round)));
    }
    @GetMapping("/complaints")
    Object complaints(@RequestParam Map<String,String> q){
        return table(q,"SELECT * FROM complaints","type,status,orderId","no,description","created","id DESC");
    }
    @GetMapping("/complaints/{id}")
    Object complaint(@PathVariable int id){
        var row=db.get("SELECT * FROM complaints WHERE id=?",id);
        db.audit(uid(),"查看投诉详情","complaints",id,"");
        boolean can="RESOLVED".equals(row.get("status"))&&db.one("""
            SELECT r.runnerId FROM complaint_runners r JOIN orders o ON o.id=? AND o.publisherId=?
            WHERE r.id=? AND NOT EXISTS(SELECT 1 FROM credits WHERE ref=?)
            """,row.get("orderId"),row.get("userId"),id,"case:"+row.get("orderId")+":"+row.get("round"))!=null;
        var order=db.get("SELECT "+SUMMARY+" FROM orders WHERE id=?",row.get("orderId"));
        OrderService.redactHistory(order);
        row.putAll(map("canScore",can,"order",order,
            "actions",db.all("SELECT * FROM audit WHERE subject='complaints' AND target=? AND action='处理投诉' ORDER BY id",id)));
        return ok(row);
    }
    @PutMapping("/complaints/{id}/status")
    Object resolve(@PathVariable int id,@RequestBody Map<String,Object> b){
        var r=db.get("SELECT * FROM complaints WHERE id=? FOR UPDATE",id);
        String status=choice(b.get("status"),"PROCESSING","RESOLVED","REJECTED"),result=text(b,"result",1000);
        state(Set.of("PENDING","PROCESSING").contains(r.get("status"))&&!status.equals(r.get("status")),"投诉已处理或状态重复");
        db.run("UPDATE complaints SET status=?,result=?,adminId=?,handled=? WHERE id=?",status,result,uid(),System.currentTimeMillis(),id);
        db.audit(uid(),"处理投诉","complaints",id,r.get("status")+" → "+status+" "+result);
        db.note(num(r.get("userId")),"COMPLAINT","投诉"+Map.of("PROCESSING","处理中","RESOLVED","已处理","REJECTED","已驳回").get(status),
            "投诉编号 "+r.get("no")+"，点击查看处理进度",num(r.get("orderId")),id);
        return ok(null);
    }
    @GetMapping("/announcements")
    Object announcements(@RequestParam Map<String,String> q){
        return table(q,"SELECT * FROM announcements","category,status","title","publishAt","updated DESC,id DESC");
    }
    @GetMapping("/announcements/{id}")
    Object announcement(@PathVariable int id){return ok(db.get("SELECT * FROM announcements WHERE id=?",id));}
    @PostMapping("/announcements")
    Object draft(@RequestBody Map<String,Object> b){return save(0,b);}
    @PutMapping("/announcements/{id}")
    Object edit(@PathVariable int id,@RequestBody Map<String,Object> b){return save(id(id),b);}
    private Object save(int id,Map<String,Object> b){
        long now=System.currentTimeMillis();
        boolean fresh=id==0;
        var old=fresh?map():db.get("SELECT * FROM announcements WHERE id=? FOR UPDATE",id);
        String title=text(b,"title",150),content=text(b,"content",10000);
        check(!sensitive(title)&&!sensitive(content),"请勿发布手机号或取件码");
        Long publish=time(b.get("publishAt")),expire=time(b.get("expireAt"));
        if("PUBLISHED".equals(old.get("status"))&&publish==null)publish=millis(old.get("publishAt"));
        check(expire==null||expire>(publish==null?now:publish),"有效期须晚于发布时间");
        var row=map("title",title,"content",content,"category",choice(b.get("category"),"NOTICE","SERVICE","ACTIVITY"),
            "top",flag(b.getOrDefault("top",0)),"publishAt",publish,"expireAt",expire,"updated",now);
        if(fresh){
            row.putAll(map("adminId",uid(),"created",now));id=db.insert("announcements",row);
        }else{
            if("PUBLISHED".equals(old.get("status"))){
                if(publish>now||millis(old.get("publishAt"))>now)row.put("notified",0);
                else if(!title.equals(old.get("title")))db.run("UPDATE notifications SET content=? WHERE announcementId=?",title,id);
            }
            db.update("announcements",id,row);
        }
        db.audit(uid(),fresh?"新增草稿":"编辑公告","announcements",id,title);
        policy.distribute(now);return ok(map("id",id));
    }
    @PutMapping("/announcements/{id}/{action:publish|offline}")
    Object publish(@PathVariable int id,@PathVariable String action){
        var r=db.get("SELECT * FROM announcements WHERE id=? FOR UPDATE",id);
        boolean on=action.equals("publish");long now=System.currentTimeMillis();
        state(on!="PUBLISHED".equals(r.get("status")),"公告状态已变化");
        long publish=Math.max(millis(r.get("publishAt")),now);
        if(on){
            check(!sensitive((String)r.get("title"))&&!sensitive((String)r.get("content")),"请先移除公告中的手机号和取件码");
            check(r.get("expireAt")==null||millis(r.get("expireAt"))>publish,"请先更新公告有效期");
            db.run("UPDATE announcements SET status='PUBLISHED',notified=0,publishAt=?,publisher=?,updated=? WHERE id=?",publish,uid(),now,id);
        }else db.run("UPDATE announcements SET status='OFFLINE',updated=? WHERE id=?",now,id);
        db.audit(uid(),on?"发布公告":"下线公告","announcements",id,r.get("status")+" → "+(on?"PUBLISHED":"OFFLINE"));
        policy.distribute(now);return ok(null);
    }
    @GetMapping("/audit")
    Object audit(@RequestParam Map<String,String> q){return table(q,"SELECT * FROM audit","subject,target","action,detail","created","id DESC");}
}

package com.qinghe.campus;

import java.util.*;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import static com.qinghe.campus.Values.*;
import static com.qinghe.campus.WebConfig.uid;

@RestController
@RequestMapping("/api")
@Transactional
class PlatformController {
    private final Db db;
    private final PolicyService policy;
    private final CampusMapper mapper;
    PlatformController(Db db,PolicyService policy,CampusMapper mapper){this.db=db;this.policy=policy;this.mapper=mapper;}

    @GetMapping("/runner")
    Object runner(){
        var row=db.one("SELECT * FROM applications WHERE userId=? ORDER BY id DESC LIMIT 1",uid());
        return ok(row==null?map("status","NONE"):row);
    }
    @PostMapping("/runner")
    Object apply(@RequestBody Map<String,Object> b){
        mapper.lockUser(uid());
        state(Set.of("NONE","REJECTED").contains(policy.identity(uid()).get("verification")),"申请已提交或已通过");
        int image=ImageService.own(db,uid(),b.get("image"));
        permit(db.one("""
            SELECT id FROM attachments WHERE image=? UNION ALL SELECT id FROM messages WHERE image=?
            UNION ALL SELECT id FROM complaints WHERE image=? UNION ALL SELECT id FROM users WHERE avatar=?
            """,image,image,image,image)==null);
        String student=text(b,"student",32).toUpperCase(Locale.ROOT);
        check(student.matches("[A-Z0-9-]{3,32}"),"请核对学号");
        db.run("INSERT INTO applications(userId,realName,student,college,phone,image,status,created) VALUES(?,?,?,?,?,?,'PENDING',?)",
            uid(),contact(b.get("realName")),student,text(b,"college",60),phone(b.get("phone")),image,System.currentTimeMillis());
        db.note(uid(),"VERIFY","认证已提交","审核通过后可接单",null,null);return ok(null);
    }
    @GetMapping("/preferences")
    Object preferences(){return ok(Optional.ofNullable(db.one("SELECT * FROM preferences WHERE id=?",uid())).orElseGet(LinkedHashMap::new));}
    @PutMapping("/preferences")
    Object prefer(@RequestBody Map<String,Object> b){
        Integer category=null;
        if(b.get("categoryId")!=null&&!"".equals(b.get("categoryId"))&&!Integer.valueOf(0).equals(b.get("categoryId"))){
            category=id(b.get("categoryId"));db.get("SELECT id FROM categories WHERE id=? AND enabled=1",category);
        }
        db.run("""
            INSERT INTO preferences(id,categoryId,campus,area) VALUES (?,?,?,?)
            ON DUPLICATE KEY UPDATE categoryId=VALUES(categoryId),campus=VALUES(campus),area=VALUES(area)
            """,uid(),category,opt(b,"campus",40),opt(b,"area",40));
        return ok(null);
    }
    @GetMapping("/credits")
    Object credits(@RequestParam Map<String,String> q){
        return ok(db.page(q,"SELECT c.*,a.status appeal,a.result FROM credits c LEFT JOIN appeals a ON a.creditId=c.id WHERE c.userId=?","c.id DESC",uid()));
    }
    @PostMapping("/credits/{id}/appeal")
    Object appeal(@PathVariable int id,@RequestBody Map<String,Object> b){
        db.get("SELECT id FROM credits WHERE userId=? AND id=? AND delta<0",uid(),id);
        String content=text(b,"content",500);check(content.length()>=2,"请补充申诉说明");
        db.run("INSERT INTO appeals(userId,creditId,content,created) VALUES(?,?,?,?)",uid(),id,content,System.currentTimeMillis());return ok(null);
    }
    @GetMapping("/admin/applications")
    Object applications(@RequestParam Map<String,String> q){
        String sql="SELECT id,userId,created,status,handled,reason,image FROM applications";
        return ok(opt(q,"status",25).isBlank()?db.page(q,sql,"id DESC"):db.page(q,sql+" WHERE status=?","id DESC",q.get("status")));
    }
    @PostMapping("/admin/applications/{id}/view")
    Object evidence(@PathVariable int id){
        var row=db.get("SELECT * FROM applications WHERE id=?",id);
        if(row.get("image")==null)throw new Failure(404,"预置账号没有材料");
        row.put("url",ImageService.url(db.get("SELECT mime,bytes FROM images WHERE id=?",row.get("image"))));
        db.audit(uid(),"核验认证材料","applications",id,"");return ok(row);
    }
    @PutMapping("/admin/applications/{id}")
    Object review(@PathVariable int id,@RequestBody Map<String,Object> b){
        var row=db.get("SELECT * FROM applications WHERE id=? FOR UPDATE",id);
        state("PENDING".equals(row.get("status")),"此申请已处理");
        String status=choice(b.get("status"),"APPROVED","REJECTED"),reason=text(b,"reason",300);
        db.run("UPDATE applications SET status=?,reason=?,adminId=?,handled=? WHERE id=?",status,reason,uid(),System.currentTimeMillis(),id);
        db.audit(uid(),"跑腿员审核","applications",id,"PENDING → "+status+" "+reason);
        db.note(num(row.get("userId")),"VERIFY",status.equals("APPROVED")?"跑腿员认证通过":"认证未通过，可重新申请",reason,null,null);
        return ok(null);
    }
    @GetMapping("/admin/credits")
    Object ledgers(@RequestParam Map<String,String> q){
        return ok(opt(q,"userId",20).isBlank()?db.page(q,"SELECT * FROM credits","id DESC"):
            db.page(q,"SELECT * FROM credits WHERE userId=?","id DESC",id(q.get("userId"))));
    }
    @GetMapping("/admin/appeals")
    Object appeals(@RequestParam Map<String,String> q){
        return ok(db.page(q,"SELECT a.*,c.delta,c.orderId,c.reason FROM appeals a JOIN credits c ON a.creditId=c.id","a.id DESC"));
    }
    @PutMapping("/admin/appeals/{id}")
    Object resolve(@PathVariable int id,@RequestBody Map<String,Object> b){
        var a=db.get("SELECT * FROM appeals WHERE id=? FOR UPDATE",id);
        state("PENDING".equals(a.get("status")),"该申诉已处理");
        String status=choice(b.get("status"),"APPROVED","REJECTED"),result=text(b,"result",300);
        int user=num(a.get("userId"));
        db.run("UPDATE appeals SET status=?,result=?,handled=?,adminId=? WHERE id=?",status,result,System.currentTimeMillis(),uid(),id);
        if(status.equals("APPROVED")){
            var row=db.get("SELECT * FROM credits WHERE id=?",a.get("creditId"));
            policy.change(user,num(row.get("orderId")),"REFUND","appeal:"+id,-num(row.get("delta")),"申诉通过，返还扣分",uid());
        }
        db.audit(uid(),"处理申诉","appeals",id,"PENDING → "+status+" "+result);
        db.note(user,"CREDIT",status.equals("APPROVED")?"申诉通过":"申诉驳回",result,null,null);
        return ok(null);
    }
    @PostMapping("/admin/penalties/{id}")
    Object penalty(@PathVariable int id,@RequestBody Map<String,Object> b){
        String rule=choice(b.get("rule"),"LATE","COMPLAINT","FRAUD"),reason=text(b,"reason",300);
        check(reason.length()>=2,"请补充核实依据");
        boolean late=rule.equals("LATE"),fraud=rule.equals("FRAUD");
        var r=db.get(late?"SELECT runnerId,orderId,round FROM alerts WHERE id=? AND stage='IN_PROGRESS'":
            """
            SELECT r.runnerId,p.orderId,p.round,p.type FROM complaints p JOIN complaint_runners r ON p.id=r.id
                JOIN orders o ON p.orderId=o.id WHERE p.id=? AND p.status='RESOLVED' AND p.userId=o.publisherId
            """,id);
        check(!fraud||"FALSE".equals(r.get("type")),"仅虚假完成投诉可选择此项");
        check(r.get("runnerId")!=null,"无可核实的跑腿员");
        policy.change(num(r.get("runnerId")),num(r.get("orderId")),rule,(late?"late:":"case:")+r.get("orderId")+":"+r.get("round"),
            late?-5:fraud?-20:-10,(late?"有责超时":fraud?"虚假完成":"投诉成立")+" · "+reason,uid());
        return ok(null);
    }
    @GetMapping("/admin/alerts")
    Object alerts(@RequestParam Map<String,String> q){
        return ok(db.page(q,"""
            SELECT a.*,o.title,o.status,o.round currentRound,EXISTS(SELECT 1 FROM credits WHERE ref=CONCAT('late:',a.orderId,':',a.round)) scored
              FROM alerts a JOIN orders o ON o.id=a.orderId
            """+("1".equals(q.get("active"))?" WHERE a.stage=o.status AND a.round=o.round":""),"a.id DESC"));
    }
    @GetMapping("/admin/evaluations")
    Object ratings(@RequestParam Map<String,String> q){return ok(db.page(q,"SELECT * FROM evaluations","id DESC"));}
    @GetMapping("/admin/settings")
    Object settings(){return ok(policy.settings());}
    @PutMapping("/admin/settings")
    Object saveSettings(@RequestBody Map<String,Object> b){
        int total=0;var value=map();
        for(String k:PolicyService.DEFAULTS.keySet()){
            int n;
            if(k.equals("cap"))n=integer(b.get(k),1,50);
            else if(k.endsWith("Minutes"))n=integer(b.get(k),1,10080);
            else{n=integer(b.get(k),0,100);total+=n;}
            value.put(k,n);
        }
        check(total==100,"五项权重之和须为 100");
        var old=policy.settings();
        db.run("INSERT INTO settings(id,value) VALUES(1,?) ON DUPLICATE KEY UPDATE value=VALUES(value)",json(value));
        db.audit(uid(),"调整系统参数","settings",1,json(map("before",old,"after",value)));
        return ok(value);
    }
    @GetMapping("/admin/experiment")
    Object experiment(@RequestParam Map<String,String> q){
        var d=dates(q);
        return ok(db.all("""
            SELECT source,count(*) views,count(accepted) accepts,ROUND(avg(score),2) score,ROUND(100.0*count(accepted)/count(*),2) rate
            FROM impressions WHERE created>=? AND created<? GROUP BY source
            """,d.from(),d.to()));
    }
}

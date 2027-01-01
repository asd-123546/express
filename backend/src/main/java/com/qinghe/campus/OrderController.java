package com.qinghe.campus;

import java.util.*;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import static com.qinghe.campus.Values.*;
import static com.qinghe.campus.WebConfig.uid;

@RestController
@RequestMapping("/api")
@Transactional
class OrderController {
    private final Db db;
    private final OrderService orders;
    private final PolicyService policy;
    private final ChatSocket chat;
    OrderController(Db db,OrderService orders,PolicyService policy,ChatSocket chat){
        this.db=db;this.orders=orders;this.policy=policy;this.chat=chat;
    }
    @GetMapping("/orders")
    Object hall(@RequestParam Map<String,String> q){return ok(orders.list(uid(),q,"hall"));}
    @GetMapping("/home")
    Object home(){
        int user=uid();
        long now=System.currentTimeMillis();
        String active=" IN ('ACCEPTED','IN_PROGRESS','WAIT_CONFIRM') ORDER BY created DESC,id DESC LIMIT 2";
        var mine=db.all("SELECT "+OrderService.SUMMARY+" FROM orders WHERE publisherId=? AND status"+active,user);
        mine.addAll(db.all("SELECT "+OrderService.SUMMARY+" FROM orders WHERE runnerId=? AND status"+active,user));
        return ok(map("user",db.get("SELECT "+USER_FIELDS+" FROM users WHERE id=?",user),
            "categories",db.all("SELECT * FROM categories WHERE enabled=1 ORDER BY sort,id"),
            "unread",db.count("SELECT count(*) FROM notifications WHERE userId=? AND readAt IS NULL",user),
            "notices",db.all("SELECT id,title,category,top,publishAt,expireAt FROM announcements WHERE "+LIVE+
                " ORDER BY top DESC,publishAt DESC,id DESC LIMIT 5",now,now),
            "active",mine,"list",orders.list(user,Map.of("pageSize","3"),"recommend")));
    }
    @GetMapping("/orders/recommendations")
    Object recommendations(@RequestParam Map<String,String> q){return ok(orders.list(uid(),q,"recommend"));}
    @GetMapping("/orders/mine/{scope:published|accepted}")
    Object mine(@PathVariable String scope,@RequestParam Map<String,String> q){return ok(orders.list(uid(),q,scope));}
    @PostMapping("/orders")
    Object publish(@RequestBody Map<String,Object> b){return ok(orders.publish(uid(),b));}
    @GetMapping("/orders/{id}")
    Object detail(@PathVariable int id){return ok(orders.detail(uid(),id));}
    @PostMapping("/orders/{id}/{action:accept|cancel|start|submit-completion|confirm-completion}")
    Object action(@PathVariable int id,@PathVariable String action,@RequestBody(required=false) Map<String,Object> b){
        return ok(orders.transition(uid(),id,b==null?map():b,action,false));
    }
    @GetMapping("/orders/{id}/timeline")
    Object timeline(@PathVariable int id){var o=orders.participant(uid(),id);return ok(orders.publicTimeline(uid(),o));}
    @PostMapping("/orders/{id}/evaluations")
    Object rate(@PathVariable int id,@RequestBody Map<String,Object> b){
        var o=orders.participant(uid(),id);
        permit(uid()==num(o.get("publisherId")));state("COMPLETED".equals(o.get("status")),"完成订单后方可评价");
        state(db.one("SELECT id FROM evaluations WHERE orderId=?",id)==null,"这笔订单已评价，请刷新查看");
        int rating=integer(b.get("rating"),1,5),runner=num(o.get("runnerId"));
        db.run("INSERT INTO evaluations(orderId,publisherId,runnerId,rating,content,created) VALUES(?,?,?,?,?,?)",
            id,uid(),runner,rating,opt(b,"content",500),System.currentTimeMillis());
        if(rating==5)policy.change(runner,id,"FIVE","five:"+id,2,"收到五星评价",null);
        orders.event(o,uid(),"USER","COMPLETED","COMPLETED","发布者已评价","",0);
        return ok(null);
    }
    @GetMapping("/orders/{id}/attachments")
    Object proofs(@PathVariable int id){
        var o=orders.participant(uid(),id);return ok(db.all(OrderService.PROOFS,id,o.get("round")));
    }
    private Map<String,Object> proofOrder(int id,Map<String,Object> b){
        var o=orders.participant(uid(),id);permit(uid()==num(o.get("runnerId")));
        state(Set.of("ACCEPTED","IN_PROGRESS").contains(o.get("status")),"当前状态不能修改凭证");
        orders.verifyRound(o,b.get("round"));return o;
    }
    @PostMapping("/orders/{id}/attachments")
    Object addProof(@PathVariable int id,@RequestBody Map<String,Object> b){
        var o=proofOrder(id,b);
        String type=choice(b.get("type"),"PICKUP","DELIVERY","OTHER");
        int image=ImageService.own(db,uid(),b.get("image"));
        var types=new ArrayList<>(db.all(OrderService.PROOFS,id,o.get("round")).stream().map(r->r.get("type")).toList());
        types.add(type);
        int missing=(types.contains("DELIVERY")?0:1)+("EXPRESS".equals(o.get("scene"))&&!types.contains("PICKUP")?1:0);
        check(types.size()+missing<=9,"最多9张，请为必需凭证留出位置");
        db.run("INSERT INTO attachments(orderId,round,sender,type,image,remark,created) VALUES(?,?,?,?,?,?,?)",
            id,o.get("round"),uid(),type,image,opt(b,"remark",300),System.currentTimeMillis());
        String status=(String)o.get("status");
        orders.event(o,uid(),"RUNNER",status,status,"已上传"+Map.of("PICKUP","取件凭证","DELIVERY","交付凭证","OTHER","其他说明").get(type),"",0);
        return ok(null);
    }
    @PostMapping("/orders/{id}/attachments/remove")
    Object remove(@PathVariable int id,@RequestBody Map<String,Object> b){
        var o=proofOrder(id,b);
        int key=id(b.get("id"));
        db.get(OrderService.PROOFS+" AND id=? AND sender=?",id,o.get("round"),key,uid());
        db.run("INSERT INTO removed_proofs(id,created) VALUES(?,?)",key,System.currentTimeMillis());
        String status=(String)o.get("status");
        orders.event(o,uid(),"RUNNER",status,status,"已移除凭证","",0);
        return ok(null);
    }
    @GetMapping("/orders/{id}/messages")
    Object history(@PathVariable int id,@RequestParam Map<String,String> q){
        var o=orders.participant(uid(),id);state(o.get("runnerId")!=null,"尚未接单，暂不能沟通");
        if(q.get("round")!=null)orders.verifyRound(o,q.get("round"));
        var page=db.page(q,"SELECT * FROM messages WHERE orderId=? AND round=?","id DESC",id,o.get("round"));
        page.put("open",ACTIVE.contains(o.get("status")));page.put("round",o.get("round"));
        return ok(page);
    }
    @PostMapping("/orders/{id}/messages")
    Object send(@PathVariable int id,@RequestBody Map<String,Object> b){
        var o=orders.participant(uid(),id);orders.verifyRound(o,b.get("round"));
        state(o.get("runnerId")!=null&&ACTIVE.contains(o.get("status")),"订单已结束，消息仅可查看");
        Integer image=b.get("image")==null?null:ImageService.own(db,uid(),b.get("image"));
        String content=str(b.get("content"),1000,image==null);
        db.run("INSERT INTO messages(orderId,round,sender,content,image,created) VALUES(?,?,?,?,?,?)",
            id,o.get("round"),uid(),content,image,System.currentTimeMillis());
        int peer=uid()==num(o.get("runnerId"))?num(o.get("publisherId")):num(o.get("runnerId"));
        int note=db.note(peer,"MESSAGE","收到新的订单消息","订单 "+o.get("no"),id,null);
        db.run("INSERT INTO message_rounds(id,round) VALUES(?,?)",note,o.get("round"));
        chat.afterCommit(peer,id);
        return ok(null);
    }
    @PostMapping("/orders/{id}/complaints")
    Object complaint(@PathVariable int id,@RequestBody Map<String,Object> b){
        var o=orders.participant(uid(),id);
        if(b.get("round")!=null)orders.verifyRound(o,b.get("round"));
        state(db.one("SELECT id FROM complaints WHERE orderId=? AND userId=? AND round=? AND status IN ('PENDING','PROCESSING')",
                id,uid(),o.get("round"))==null,"本轮已有反馈在处理，请到我的投诉查看进度");
        String no=no("TS");
        Integer image=b.get("image")==null?null:ImageService.own(db,uid(),b.get("image"));
        int key=db.insert("complaints",map("no",no,"orderId",id,"round",o.get("round"),"userId",uid(),
            "type",choice(b.get("type"),"MISSING","DAMAGE","DELAY","DISPUTE","FALSE","OTHER"),
            "description",text(b,"description",1000),"image",image,"created",System.currentTimeMillis()));
        if(o.get("runnerId")!=null)db.run("INSERT INTO complaint_runners(id,runnerId) VALUES(?,?)",key,o.get("runnerId"));
        db.note(uid(),"COMPLAINT","投诉已提交","投诉编号 "+no,id,key);
        return ok(map("id",key,"no",no));
    }
    @GetMapping("/complaints/mine")
    Object complaints(@RequestParam Map<String,String> q){
        return ok(db.page(q,MY_CASES,"c.id DESC",uid()));
    }
    private static final String MY_CASES="""
        SELECT c.id,c.no,c.orderId,c.type,c.description,c.image,c.status,c.result,c.created,c.handled,o.no orderNo
        FROM complaints c JOIN orders o ON o.id=c.orderId WHERE c.userId=?
        """;
    @GetMapping("/complaints/mine/{id}")
    Object progress(@PathVariable int id){
        var row=db.get(MY_CASES+" AND c.id=?",uid(),id);
        // 仅展示针对本人投诉的公开答复，不返回管理员信息、查阅日志或其他轮次的证据。
        var steps=new ArrayList<Map<String,Object>>();
        steps.add(map("status","PENDING","created",row.get("created"),"result","反馈已提交"));
        for(var entry:db.all("""
                SELECT created,detail FROM audit WHERE subject='complaints' AND target=?
                AND action='处理投诉' ORDER BY id
                """,id)){
            String[] change=entry.get("detail").toString().split(" ",4);
            if(change.length==4&&change[1].equals("→")&&Set.of("PROCESSING","RESOLVED","REJECTED").contains(change[2]))
                steps.add(map("status",change[2],"created",entry.get("created"),"result",change[3]));
        }
        if(row.get("handled")!=null&&!Objects.equals(steps.get(steps.size()-1).get("status"),row.get("status")))
            steps.add(map("status",row.get("status"),"created",row.get("handled"),"result",row.get("result")));
        row.put("progress",steps);
        return ok(row);
    }
}

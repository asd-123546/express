package com.qinghe.campus;

import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static com.qinghe.campus.Values.*;
import java.util.regex.Pattern;
import java.text.Normalizer;

@Service
class OrderService {
    static final String SUMMARY="id,no,title,categoryId,category,scene,pickup,destination,campus,area,destCampus,destArea,status,created,expected,reward";
    static final String AVAILABLE="status='PENDING' AND (expected IS NULL OR expected>?) AND publisherId IN(SELECT id FROM users WHERE enabled=1)";
    private static final String PUBLIC=SUMMARY.replace("pickup,destination","pickupBrief AS pickup,destinationBrief AS destination");
    private static final Pattern PLACE=Pattern.compile("^(?:(?:[东南西北]门(?:快递)?驿站|[东南西北]门|[\\p{IsHan}]{0,12}?(?:公寓|宿舍楼|宿舍|教学楼|图书馆|体育馆|食堂|驿站|快递中心|活动中心|餐厅|超市|咖啡店|信息楼|号楼))(?:\\s*[A-Z\\d]{1,2}(?:号楼|栋|幢))?|[A-Z\\d]{1,2}(?:号楼|栋|幢))");
    static final String PROOFS="SELECT * FROM attachments WHERE orderId=? AND round=? AND id NOT IN (SELECT id FROM removed_proofs)";
    private final Db db;
    private final CampusMapper mapper;
    private final PolicyService policy;
    private final Recommendation recommendation;
    OrderService(Db db,CampusMapper mapper,PolicyService policy,Recommendation recommendation){
        this.db=db;this.mapper=mapper;this.policy=policy;this.recommendation=recommendation;
    }
    static String brief(Object value){
        var m=PLACE.matcher(Normalizer.normalize(Objects.toString(value,"").strip(),Normalizer.Form.NFKC));
        return m.find()?m.group():"详细地点接单后可见";
    }
    static String region(Object value){
        String s=Normalizer.normalize(Objects.toString(value,"").strip(),Normalizer.Form.NFKC);
        return s.matches("(?!.*(?:房|室|单元|寝))[\\p{IsHan}A-Za-z· ]{1,24}(?:\\d{1,2}区)?")?s:"";
    }
    static void hide(Map<String,Object> row){
        for(String key:List.of("pickup","destination"))row.put(key,brief(row.get(key)));
        for(String key:List.of("campus","area","destCampus","destArea"))row.put(key,region(row.get(key)));
    }
    // 对历史记录按当前规则重新提取摘要，兼容旧数据中保存的完整地点。
    static void redactHistory(Map<String,Object> row){
        if(ACTIVE.contains(row.get("status")))return;
        hide(row);
        for(String key:List.of("pickup","destination")){
            row.remove(key+"Brief");
            if("详细地点接单后可见".equals(row.get(key)))row.put(key,"详细地点已隐藏");
        }
    }
    @SuppressWarnings("unchecked")
    static void redactPage(Map<String,Object> result){
        ((List<Map<String,Object>>)result.get("records")).forEach(OrderService::redactHistory);
    }
    void location(int uid,Map<String,Object> row,Map<String,Object> b,String key,boolean dest){
        String campus=dest?"destCampus":"campus",area=dest?"destArea":"area";
        if(b.get(key+"Id")!=null&&!"".equals(b.get(key+"Id"))){
            var a=db.get("SELECT * FROM addresses WHERE userId=? AND id=? FOR SHARE",uid,id(b.get(key+"Id")));
            if(b.get(key+"Version")!=null)state(Objects.equals(time(b.get(key+"Version")),millis(a.get("updated"))),"地址已变动，请刷新并重新确认");
            String address=String.join(" ",List.of("building","room","detail").stream().map(k->Objects.toString(a.get(k),"")).filter(s->!s.isBlank()).toList());
            row.putAll(map(key,address,key+"Brief",brief("".equals(a.get("building"))?a.get("label"):a.get("building")),campus,a.get("campus"),area,a.get("area")));
        }else{
            String address=text(b,key,200);
            row.putAll(map(key,address,key+"Brief",brief(address),campus,opt(b,campus,40),area,opt(b,area,40)));
        }
    }
    Map<String,Object> publish(int uid,Map<String,Object> b){
        long now=System.currentTimeMillis();
        var publisher=found(mapper.lockUser(uid));
        permit(num(publisher.get("enabled"))==1);
        check(!Objects.toString(publisher.get("phone"),"").isBlank(),"请先在个人资料中补充手机号");
        // 同一发布者的重试先核对落库结果，即使此时分类、截止时间或地址已变更。
        String request=text(b,"requestId",100);
        var existing=db.one("SELECT id,no FROM orders WHERE publisherId=? AND requestId=?",uid,request);
        if(existing!=null)throw new Failure(409,"该任务已发布，请核对原订单",
            map("reason","ORDER_EXISTS","id",existing.get("id"),"no",existing.get("no")));
        String title=text(b,"title",40);
        check(title.length()>=2&&request.length()>=6,"请检查标题和提交编号");
        int cat=id(b.get("categoryId"));
        var category=db.one("SELECT name,scene FROM categories WHERE enabled=1 AND id=? FOR SHARE",cat);
        if(category==null)throw new Failure(404,"分类已停用或不存在，请刷新并重新选择");
        String scene=(String)category.get("scene");
        Long expected=time(b.get("expected"));check(expected==null||expected>now,"期望完成时间应晚于当前时间");
        check(b.get("extra") instanceof Map,"请补充任务详情");
        var x=(Map<?,?>)b.get("extra");
        Map<String,Object> extra=map();
        if(scene.equals("EXPRESS"))extra.putAll(map("code",str(x.get("code"),80,true),"company",str(x.get("company"),30,false)));
        else{
            extra.putAll(map("item",str(x.get("item"),200,true),"quantity",integer(x.get("quantity"),1,999)));
            if(scene.equals("PURCHASE"))extra.putAll(map("budget",money(x.get("budget")),"substitute",x.get("substitute")==null?0:flag(x.get("substitute")),"rule",str(x.get("rule"),200,false)));
            else extra.put("handover",str(x.get("handover"),200,false));
        }
        var row=map("no",no("QH"),"publisherId",uid,"categoryId",cat,"category",category.get("name"),"scene",scene,
            "title",title,"description",text(b,"description",500),"contact",contact(b.get("contact")),"phone",phone(b.get("phone")),
            "expected",expected,"reward",money(b.get("reward")),"extra",json(extra),"requestId",request,"status","PENDING","created",now,"updated",now);
        location(uid,row,b,"pickup",false);location(uid,row,b,"destination",true);
        var visible=new LinkedHashMap<>(extra);
        String secret=Objects.toString(visible.remove("code"),"");
        for(String k:List.of("title","description","pickupBrief","destinationBrief","campus","area","destCampus","destArea"))visible.put(k,row.get(k));
        String key=publicText(secret);
        for(Object v:visible.values())if(v instanceof String s)
            check(!sensitive(s)&&(key.isBlank()||secret.length()<4||!publicText(s).contains(key)),"请从公开信息中移除手机号和取件码");
        int order=db.insert("orders",row);
        row.put("id",order);
        event(row,uid,"USER",null,"PENDING","已发布订单","",0);
        return map("id",order,"no",row.get("no"),"status","PENDING");
    }
    Map<String,Object> list(int uid,Map<String,String> q,String scope){
        boolean hall=scope.equals("hall")||scope.equals("recommend");
        long now=System.currentTimeMillis();
        String owner=scope.equals("published")?"publisherId":"runnerId";
        String sql="SELECT "+(hall?PUBLIC:SUMMARY)+" FROM orders WHERE "+(hall?AVAILABLE+" AND publisherId<>?":owner+"=?");
        List<Object> args=new ArrayList<>();
        if(hall)args.add(now);
        args.add(uid);
        if(!opt(q,"categoryId",20).isBlank()){sql+=" AND categoryId=?";args.add(id(q.get("categoryId")));}
        if(hall&&!opt(q,"area",40).isBlank()){sql+=" AND (area=? OR destArea=?)";args.add(q.get("area"));args.add(q.get("area"));}
        if(hall&&"1".equals(q.get("urgent"))){sql+=" AND expected<=?";args.add(now+1800000);}
        if(!hall&&"1".equals(q.get("active")))sql+=" AND status IN ('ACCEPTED','IN_PROGRESS','WAIT_CONFIRM')";
        if(!hall&&!opt(q,"status",30).isBlank()){sql+=" AND status=?";args.add(q.get("status"));}
        if(!opt(q,"keyword",40).isBlank()){sql+=" AND instr(title,?)>0";args.add(q.get("keyword").strip());}
        String sort=switch(q.getOrDefault("sort","")){
            case "reward"->"reward DESC,id DESC";
            case "deadline"->"expected IS NULL,expected,id";
            case "oldest"->"created,id";
            default->"created DESC,id DESC";
        };
        boolean rec=scope.equals("recommend");
        var result=rec?recommendation.list(uid,q,sql,args,now):db.page(q,sql,sort,args.toArray());
        if(result.containsKey("blockedReason"))return result;
        if(!hall){
            if("accepted".equals(scope))redactPage(result);
            var counts=map();
            for(var r:db.all("SELECT status,count(*) n FROM orders WHERE "+owner+"=? GROUP BY status",uid))counts.put((String)r.get("status"),r.get("n"));
            result.put("counts",counts);return result;
        }
        @SuppressWarnings("unchecked") var rows=(List<Map<String,Object>>)result.get("records");
        var areas=db.all("SELECT DISTINCT area FROM (SELECT area FROM orders WHERE "+AVAILABLE+" AND publisherId<>? UNION SELECT destArea FROM orders WHERE "+AVAILABLE+" AND publisherId<>?) AS all_areas WHERE area<>'' ORDER BY area",now,uid,now,uid);
        result.put("areas",areas.stream().map(r->region(r.get("area"))).filter(s->!s.isEmpty()).distinct().toList());
        rows.forEach(OrderService::hide);
        if(!rows.isEmpty()){
            StringBuilder insert=new StringBuilder("INSERT INTO impressions(userId,orderId,round,source,score,created) SELECT ?,o.id,o.round,?,CASE o.id ");
            boolean ranked=rec&&!Boolean.TRUE.equals(result.get("fallback"));
            var values=new ArrayList<Object>(List.of(uid,ranked?"recommend":"hall"));
            for(var row:rows){
                insert.append(" WHEN ? THEN ?");values.add(row.get("id"));values.add(row.get("score"));
            }
            insert.append(" END,? FROM orders o WHERE o.status='PENDING' AND o.id IN (")
                .append(String.join(",",Collections.nCopies(rows.size(),"?")))
                .append(") ON DUPLICATE KEY UPDATE created=VALUES(created),score=VALUES(score)");
            values.add(now);
            for(var row:rows)values.add(row.get("id"));
            db.run(insert.toString(),values.toArray());
        }
        return result;
    }
    Map<String,Object> participant(int uid,int id){
        var o=found(mapper.lockOrder(id));
        permit(uid==num(o.get("publisherId"))||uid==num(o.get("runnerId")));
        return o;
    }
    void verifyRound(Map<String,Object> o,Object round){
        int current=num(o.get("round"));
        state(round==null?current<=1:integer(round,0,Integer.MAX_VALUE)==current,"接单人已变更，请退出后重新进入订单");
    }
    List<Map<String,Object>> timeline(int id){return db.all("SELECT * FROM events WHERE orderId=? ORDER BY id",id);}
    List<Map<String,Object>> publicTimeline(int uid,Map<String,Object> order){
        var events=timeline(num(order.get("id")));
        for(var event:events){
            boolean otherRunner=uid!=num(order.get("publisherId"))&&"RUNNER".equals(event.get("role"))&&num(event.get("actor"))!=uid;
            if(otherRunner||sensitive(Objects.toString(event.get("remark"),"")))event.put("remark","");
            if(otherRunner||"ADMIN".equals(event.get("role")))event.remove("actor");
        }
        return events;
    }
    Map<String,Object> detail(int uid,int id){
        var o=found(mapper.lockOrder(id));
        long now=System.currentTimeMillis();
        if("PENDING".equals(o.get("status"))&&o.get("expected")!=null&&millis(o.get("expected"))<=now)policy.alert(o,now);
        boolean owner=num(o.get("publisherId"))==uid,runner=num(o.get("runnerId"))==uid;
        var extra=object(o.get("extra"));
        if(!owner&&!runner){
            permit(db.one("SELECT id FROM orders WHERE id=? AND "+AVAILABLE,id,now)!=null);
            extra.remove("code");
            var row=db.get("SELECT "+PUBLIC+",description FROM orders WHERE id=?",id);
            hide(row);row.putAll(map("extra",extra,"viewer","VISITOR"));return row;
        }
        boolean active=ACTIVE.contains(o.get("status"));
        o.remove("requestId");
        if(runner&&!active){
            extra.remove("code");o.remove("phone");o.remove("contact");
            redactHistory(o);
        }
        var other=o.get(owner?"runnerId":"publisherId");
        if(other!=null){
            var peer=db.get("SELECT nickname,phone FROM users WHERE id=?",other);
            o.put("peer",peer.get("nickname"));if(active)o.put("peerPhone",peer.get("phone"));
        }
        o.putAll(map("extra",extra,"viewer",owner?"USER":"RUNNER","timeline",publicTimeline(uid,o),
            "incomeRecorded",db.one("SELECT id FROM income WHERE orderId=? AND status='VALID'",id)!=null,
            "attachments",db.all(PROOFS,id,o.get("round")),
            "evaluation",db.one("SELECT rating,CASE WHEN hidden=0 THEN content ELSE '评价内容已隐藏' END content FROM evaluations WHERE orderId=?",id)));
        return o;
    }
    void event(Map<String,Object> o,int uid,String role,String previous,String status,String title,String remark,int newRunner){
        int order=num(o.get("id"));
        db.run("INSERT INTO events(orderId,actor,role,previous,status,title,remark,created) VALUES(?,?,?,?,?,?,?,?)",
                order,uid,role,previous,status,title,remark,System.currentTimeMillis());
        var recipients=new LinkedHashSet<>(List.of(num(o.get("publisherId")),num(o.get("runnerId")),newRunner));
        for(int who:recipients)if(who>0)db.note(who,"ORDER",title,"订单 "+o.get("no"),order,null);
    }
    Map<String,Object> transition(int uid,int id,Map<String,Object> b,String action,boolean admin){
        var o=found(mapper.lockOrder(id));
        String old=(String)o.get("status"),next,title;
        int publisher=num(o.get("publisherId")),runner=num(o.get("runnerId"));
        boolean owner=uid==publisher;
        String reason=admin?text(b,"reason",500):"";
        if(!action.equals("accept")&&b.get("round")!=null)verifyRound(o,b.get("round"));
        long now=System.currentTimeMillis();
        if(admin){
            switch(action){
                case "close"->{state(old.equals("PENDING")||ACTIVE.contains(old));next="CANCELLED";title="管理员关闭订单";}
                case "reverse"->{
                    state(old.equals("COMPLETED"));next="CANCELLED";title="管理员撤销完成";
                    db.run("UPDATE income SET status='REVERSED',reversed=?,reason=? WHERE orderId=? AND status='VALID'",now,reason,id);
                    for(var credit:db.all("SELECT * FROM credits WHERE orderId=? AND rule IN ('COMPLETE','FIVE') ORDER BY id",id))
                        policy.change(num(credit.get("userId")),id,"REVERSE","reverse:"+credit.get("id"),-num(credit.get("delta")),"撤销完成，冲回原奖励",uid);
                }
                case "complete"->{state(old.equals("WAIT_CONFIRM"));next="COMPLETED";title="管理员核实完成";}
                case "release"->{state(old.equals("ACCEPTED"));next="PENDING";runner=0;title="管理员解除接单";}
                default->throw new Failure(400,"未知的订单操作");
            }
            db.audit(uid,title,"orders",id,old+" → "+next+" "+reason);
        }else switch(action){
            case "accept"->{
                if(owner)throw new Failure(403,"不能接取自己发布的订单");
                state(old.equals("PENDING"),"该订单已被接取或关闭，请刷新大厅");
                policy.eligible(found(mapper.lockUser(uid)));
                now=System.currentTimeMillis();
                state(mapper.claim(id,uid,now)==1,"订单已过期或不可接取");
                db.run("UPDATE impressions SET accepted=? WHERE userId=? AND orderId=? AND round=? ORDER BY created DESC,id DESC LIMIT 1",now,uid,id,o.get("round"));
                runner=uid;next="ACCEPTED";title="跑腿员已接单";
            }
            case "cancel"->{
                reason=text(b,"reason",500);
                if(owner){state(old.equals("PENDING"));next="CANCELLED";title="发布者取消订单";}
                else{
                    permit(runner==uid);state(old.equals("ACCEPTED"));
                    policy.change(uid,id,"ABANDON","leave:"+id+":"+o.get("round"),-3,"开始前放弃任务",null);
                    runner=0;next="PENDING";title="跑腿员放弃任务";
                }
            }
            case "start"->{permit(uid==runner);state(old.equals("ACCEPTED"));next="IN_PROGRESS";title="已开始执行";}
            case "submit-completion"->{
                permit(uid==runner);state(old.equals("IN_PROGRESS"));
                var types=db.all(PROOFS,id,o.get("round")).stream().map(r->r.get("type")).toList();
                state(!o.get("scene").equals("EXPRESS")||types.contains("PICKUP"),"请先上传取件凭证");
                state(types.contains("DELIVERY"),"请先上传交付凭证");
                next="WAIT_CONFIRM";title="已送达，等待确认";
            }
            case "confirm-completion"->{permit(owner);state(!old.equals("COMPLETED"),"订单已确认完成，请刷新详情");state(old.equals("WAIT_CONFIRM"));next="COMPLETED";title="发布者确认完成";}
            default->throw new Failure(400,"未知的订单操作");
        }
        if(!action.equals("accept")){
            state(db.run("UPDATE orders SET status=?,runnerId=?,updated=?,completed=?,cancelReason=? WHERE id=? AND status=? AND round=?",
                next,runner==0?null:runner,now,next.equals("COMPLETED")?now:o.get("completed"),next.equals("CANCELLED")?reason:null,id,old,o.get("round"))==1);
        }
        if(next.equals("COMPLETED")){
            policy.change(runner,id,"COMPLETE","done:"+id,1,"完成订单",admin?uid:null);
            if(!admin)db.run("INSERT INTO income(orderId,runnerId,no,category,amount,completed) VALUES(?,?,?,?,?,?)",
                    id,runner,o.get("no"),o.get("category"),o.get("reward"),now);
        }
        event(o,uid,admin?"ADMIN":owner?"USER":"RUNNER",old,next,title,reason,runner);
        return map("id",id,"status",next);
    }
}

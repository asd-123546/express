package com.qinghe.campus;

import java.util.*;
import org.springframework.stereotype.Service;
import org.slf4j.LoggerFactory;
import static com.qinghe.campus.Values.*;

@Service
class Recommendation {
    private static final org.slf4j.Logger log=LoggerFactory.getLogger(Recommendation.class);
    private final Db db;
    private final PolicyService policy;
    Recommendation(Db db,PolicyService policy){this.db=db;this.policy=policy;}

    record Profile(String campus,String area,int preference,Map<Integer,Integer> counts,int max,
                   int active,Double average,Map<String,Object> weights){}
    static void score(Map<String,Object> row,Profile p,long now){
        String campus=Objects.toString(row.get("campus"),""),area=Objects.toString(row.get("area"),"");
        int category=num(row.get("categoryId"));
        int region=p.campus.isBlank()||campus.isBlank()?60:!p.campus.equals(campus)?30:
                p.area.isBlank()||area.isBlank()?60:p.area.equals(area)?100:70;
        double pref=p.preference>0?(p.preference==category?100:30):p.max>0?100.0*p.counts.getOrDefault(category,0)/p.max:60;
        double left=(millis(row.get("expected"))-now)/60000.0;
        int possible=row.get("expected")==null?60:left>60?100:left>=30?80:left>=15?60:left>=5?30:0;
        int time=Math.max(0,possible-p.active*10);
        int reward=60;
        if(row.get("reward")!=null&&p.average!=null){
            double delta=Math.abs(num(row.get("reward"))-p.average);
            reward=delta<=p.average*.2?100:delta<=p.average*.5?70:40;
        }
        double age=(now-millis(row.get("created")))/60000.0;
        int fresh=age<=5?100:age<=15?85:age<=30?65:age<=60?40:20;
        List<String> reasons=new ArrayList<>();
        if(region>=70)reasons.add(region==100?"同校区同区域":"同校区");
        if(pref>=80)reasons.add(p.preference>0?"偏好类型":"常接类型");
        if(time>=80)reasons.add("时间充裕");
        if(reward==100)reasons.add("报酬符合历史偏好");
        if(fresh>=85)reasons.add("刚刚发布");
        if(reasons.isEmpty())reasons.add(possible<60?"注意剩余时间":"综合匹配");
        var factors=map("region",region,"preference",pref,"time",time,"reward",reward,"fresh",fresh);
        var parts=new ArrayList<Map<String,Object>>();
        double total=0;
        for(var entry:factors.entrySet()){
            int weight=num(p.weights.get(entry.getKey()));
            double value=((Number)entry.getValue()).doubleValue()*weight;
            total+=value;
            parts.add(map("key",entry.getKey(),"raw",entry.getValue(),"weight",weight,"value",Math.round(value)/100.0));
        }
        row.putAll(map("score",Math.round(total)/100.0,"factors",factors,"parts",parts,"reasons",reasons));
    }
    Map<String,Object> list(int uid,Map<String,String> q,String sql,List<Object> args,long now){
        int page=integer(q.getOrDefault("pageNum","1"),1,1000000),size=integer(q.getOrDefault("pageSize","15"),1,100);
        var user=db.get("SELECT "+USER_FIELDS+" FROM users WHERE id=?",uid);
        try{policy.eligible(user);}catch(Failure e){
            return map("records",List.of(),"total",0,"pageNum",page,"pageSize",size,"fallback",false,"blockedReason",e.getMessage(),"areas",List.of());
        }
        // 权限、资格和请求参数必须先验证。评分异常只能改变排序，不能放宽候选范围。
        try{
            return ranked(uid,sql,args,now,user,page,size);
        }catch(RuntimeException failure){
            if(failure instanceof org.springframework.dao.PessimisticLockingFailureException)throw failure;
            log.warn("推荐评分不可用，按发布时间返回订单 ({})",failure.getClass().getSimpleName());
            var fallback=db.page(q,sql,"created DESC,id DESC",args.toArray());
            fallback.put("fallback",true);
            return fallback;
        }
    }
    private Map<String,Object> ranked(int uid,String sql,List<Object> args,long now,Map<String,Object> user,int page,int size){
        var rows=db.all(sql+" ORDER BY created DESC,id DESC LIMIT 500",args.toArray());
        var pref=policy.preference(uid);
        Map<Integer,Integer> counts=new HashMap<>();int max=0;
        for(var h:db.all("SELECT categoryId,count(*) n FROM orders WHERE runnerId=? AND status='COMPLETED' GROUP BY categoryId",uid)){
            int n=num(h.get("n"));max=Math.max(max,n);counts.put(num(h.get("categoryId")),n);
        }
        Number average=(Number)db.get("SELECT avg(reward) n FROM orders WHERE runnerId=? AND status='COMPLETED'",uid).get("n");
        var p=new Profile(region(pref,user,"campus"),region(pref,user,"area"),num(pref.get("categoryId")),counts,max,
            (int)db.count("SELECT count(*) FROM orders WHERE runnerId=? AND status='IN_PROGRESS'",uid),
            average==null?null:average.doubleValue(),policy.settings());
        rows.forEach(row->score(row,p,now));
        rows.sort(Comparator.comparingDouble((Map<String,Object> r)->(double)r.get("score")).reversed());
        int start=Math.min(rows.size(),(page-1)*size);
        return map("records",rows.subList(start,Math.min(start+size,rows.size())),"total",rows.size(),"pageSize",size,"pageNum",page,"fallback",false);
    }
    private String region(Map<String,Object> pref,Map<String,Object> user,String key){
        String s=Objects.toString(pref.get(key),"");
        return s.isBlank()?Objects.toString(user.get(key),""):s;
    }
}

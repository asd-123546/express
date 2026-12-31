package com.qinghe.campus;

import java.util.*;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import static com.qinghe.campus.Values.*;
import static com.qinghe.campus.WebConfig.uid;
import org.springframework.transaction.annotation.Isolation;

@RestController
@RequestMapping("/api/admin")
class ReportsController {
    private final Db db;
    private final String reconciliation=Bootstrap.sql("02-order-check.sql").strip().replaceFirst(";$","");
    ReportsController(Db db){this.db=db;}

    @GetMapping("/reconciliation")
    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    Object reconciliation(@RequestParam Map<String,String> q){
        String sql="SELECT * FROM ("+reconciliation+") AS checked WHERE 1=1";
        List<Object> args=new ArrayList<>();
        if(!opt(q,"no",60).isEmpty()){sql+=" AND no=?";args.add(q.get("no").strip());}
        if(!opt(q,"result",10).isEmpty())sql+=choice(q.get("result"),"issue","ok").equals("issue")?" AND issue IS NOT NULL":" AND issue IS NULL";
        var page=db.page(q,sql,"created DESC,id DESC",args.toArray());
        page.put("database",db.get("""
            SELECT 'MySQL' engine,VERSION() AS version,
              (SELECT count(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_type='BASE TABLE') AS tables,
              (SELECT count(*) FROM users) AS users,(SELECT count(*) FROM orders) AS orders,
              (SELECT count(*) FROM events) AS events,(SELECT count(*) FROM income WHERE status='VALID') AS bills
            """));
        return ok(page);
    }
    private List<Map<String,Object>> trend(String table,String period,Dates d){
        String bucket=switch(period){
            case "week"->"DATE_FORMAT(DATE_SUB(FROM_UNIXTIME(created/1000), INTERVAL WEEKDAY(FROM_UNIXTIME(created/1000)) DAY),'%Y-%m-%d')";
            case "month"->"DATE_FORMAT(FROM_UNIXTIME(created/1000),'%Y-%m')";
            default->"DATE_FORMAT(FROM_UNIXTIME(created/1000),'%Y-%m-%d')";
        };
        return db.all("SELECT "+bucket+" label,COUNT(*) count FROM "+table+" WHERE created>=? AND created<? GROUP BY label ORDER BY label",d.from(),d.to());
    }
    private Double pct(long n,long total){return total==0?null:Math.round(n*1000.0/total)/10.0;}
    private Map<String,Object> stats(Map<String,String> q){
        var d=dates(q);String period=choice(q.getOrDefault("period","day"),"day","week","month");
        String where=" WHERE created>=? AND created<?";
        var status=db.all("SELECT status label,count(*) count FROM orders"+where+" GROUP BY status ORDER BY count DESC",d.from(),d.to());
        var counts=map();long total=0;
        for(var row:status){counts.put((String)row.get("label"),row.get("count"));total+=millis(row.get("count"));}
        var categories=db.all("SELECT category label,count(*) count FROM orders"+where+" GROUP BY category ORDER BY count DESC",d.from(),d.to());
        for(var row:categories)row.put("percent",pct(millis(row.get("count")),total));
        var ranking=db.all("""
            SELECT actor id,u.nickname,count(*) accepted,
            sum(CASE WHEN o.status='COMPLETED' AND o.runnerId=e.actor AND e.id=(SELECT max(id) FROM events WHERE orderId=o.id AND status='ACCEPTED' AND previous='PENDING') THEN 1 ELSE 0 END) completed
            FROM events e JOIN users u ON u.id=e.actor JOIN orders o ON o.id=e.orderId
            WHERE e.status='ACCEPTED' AND e.previous='PENDING' AND e.created>=? AND e.created<?
            GROUP BY actor,u.nickname ORDER BY accepted DESC,completed DESC,actor LIMIT 10
            """,d.from(),d.to());
        return map("total",total,"status",status,"counts",counts,"category",categories,"ranking",ranking,
            "users",db.get("SELECT count(*) total,coalesce(sum(enabled),0) enabled FROM users"),
            "income",db.get("SELECT count(*) count,coalesce(sum(amount),0) amount FROM income WHERE status='VALID' AND completed>=? AND completed<?",d.from(),d.to()),
            "trend",trend("orders",period,d),"growth",trend("users",period,d),
            "rates",map("completed",pct(millis(counts.get("COMPLETED")),total),"cancelled",pct(millis(counts.get("CANCELLED")),total)));
    }
    @GetMapping("/dashboard") @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    Object dashboard(@RequestParam Map<String,String> q){return ok(stats(q));}
    @GetMapping("/statistics/{group}/{metric}") @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    Object statistic(@PathVariable String group,@PathVariable String metric,@RequestParam Map<String,String> q){
        String key=found(Map.of("orders/trend","trend","orders/category","category","orders/status","status","users/trend","growth",
            "runners/ranking","ranking","orders/rates","rates").get(group+"/"+metric));
        return ok(stats(q).get(key));
    }
    @PostMapping("/export") @Transactional
    Object export(@RequestBody Map<String,Object> b){
        String type=choice(b.get("type"),"users","orders","income");
        var d=dates(b);
        String clock=type.equals("income")?"completed":"created";
        List<String> header;
        String fields;
        switch(type){
            case "users"->{
                header=List.of("编号","昵称","手机（脱敏）","校区","区域","启用","注册时间");
                fields="id,nickname,"+MASKED+",campus,area,enabled";
            }
            case "orders"->{
                header=List.of("订单号","分类","标题","发布者","跑腿员","状态","报酬（元）","发布时间");
                fields="no,category,title,publisherId,runnerId,status,reward/100.0 amount";
            }
            default->{
                header=List.of("订单号","跑腿员","分类","金额（元）","状态","完成时间");
                fields="no,runnerId,category,amount/100.0 amount,status";
            }
        }
        var rows=db.all("SELECT "+fields+",DATE_FORMAT(FROM_UNIXTIME("+clock+"/1000),'%Y-%m-%d %H:%i:%s') time FROM "+type+
                " WHERE "+clock+">=? AND "+clock+"<? ORDER BY id LIMIT 10001",d.from(),d.to());
        check(rows.size()<=10000,"请缩小日期范围，单次最多导出一万行");
        db.audit(uid(),"导出报表",type,0,rows.size()+" 行");
        return ok(map("header",header,"rows",rows.stream().map(r->new ArrayList<>(r.values())).toList()));
    }
}

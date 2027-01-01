package com.qinghe.campus;

import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static com.qinghe.campus.Values.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import java.sql.Statement;

@Service
class Db {
    final JdbcTemplate jdbc;
    Db(JdbcTemplate jdbc){this.jdbc=jdbc;}

    List<Map<String,Object>> all(String sql,Object... args){return jdbc.queryForList(sql,args);}
    Map<String,Object> one(String sql,Object... args){
        var rows=all(sql,args);
        return rows.isEmpty()?null:rows.get(0);
    }
    Map<String,Object> get(String sql,Object... args){return found(one(sql,args));}
    long count(String sql,Object... args){return jdbc.queryForObject(sql,Long.class,args);}
    int run(String sql,Object... args){return jdbc.update(sql,args);}

    // All table/column names are supplied by the service, never by request parameters.
    private String name(String s){
        if(!s.matches("[a-zA-Z_][a-zA-Z_0-9]*"))throw new IllegalArgumentException();
        return "`"+s+"`";
    }
    int insert(String table,Map<String,Object> row){
        var names=row.keySet().stream().map(this::name).toList();
        String sql="INSERT INTO "+name(table)+" ("+String.join(",",names)+") VALUES ("+
            String.join(",",Collections.nCopies(names.size(),"?"))+")";
        var keys=new GeneratedKeyHolder();
        jdbc.update(connection->{
            var p=connection.prepareStatement(sql,Statement.RETURN_GENERATED_KEYS);
            int i=1;
            for(Object value:row.values())p.setObject(i++,value);
            return p;
        },keys);
        return keys.getKey()==null?0:keys.getKey().intValue();
    }
    void update(String table,int id,Map<String,Object> row){
        var cols=row.keySet().stream().map(k->name(k)+"=?").toList();
        List<Object> values=new ArrayList<>(row.values());
        values.add(id);
        if(run("UPDATE "+name(table)+" SET "+String.join(",",cols)+" WHERE id=?",values.toArray())==0)
            throw new Failure(404,"记录不存在");
    }
    Map<String,Object> page(Map<String,String> q,String sql,String order,Object... args){
        int page=integer(q.getOrDefault("pageNum","1"),1,1000000),size=integer(q.getOrDefault("pageSize","15"),1,100);
        long total=count("SELECT count(*) FROM ("+sql+") AS records_total",args);
        return map("pageNum",page,"pageSize",size,"total",total,
            "records",all(sql+" ORDER BY "+order+" LIMIT "+size+" OFFSET "+((page-1)*size),args));
    }
    void audit(int uid,String action,String subject,int target,String detail){
        run("INSERT INTO audit(adminId,action,subject,target,detail,created) VALUES (?,?,?,?,?,?)",
            uid,action,subject,target,detail.replaceAll("1[3-9][0-9]{9}","[手机号已隐藏]"),System.currentTimeMillis());
    }
    int note(int uid,String type,String title,String content,Integer order,Integer complaint){
        if(sensitive(content))content="请打开关联业务查看详情";
        return insert("notifications",map("userId",uid,"type",type,"title",title,"content",content,
                "orderId",order,"complaintId",complaint,"created",System.currentTimeMillis()));
    }
}

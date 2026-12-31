package com.qinghe.campus;

import java.util.*;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import static com.qinghe.campus.Values.*;
import java.nio.file.*;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicBoolean;
import org.springframework.transaction.annotation.Isolation;

@RestController
class BackupController {
    private final Db db;
    private final AtomicBoolean busy=new AtomicBoolean();
    BackupController(Db db){this.db=db;}

    private static String literal(Object value){
        if(value==null)return "NULL";
        if(value instanceof Number)return value.toString();
        if(value instanceof Boolean b)return b?"1":"0";
        if(value instanceof byte[] bytes)return "X'"+HexFormat.of().formatHex(bytes)+"'";
        return "CONVERT(X'"+HexFormat.of().formatHex(value.toString().getBytes(StandardCharsets.UTF_8))+"' USING utf8mb4)";
    }
    @PostMapping("/api/admin/backup")
    @Transactional(isolation=Isolation.REPEATABLE_READ,rollbackFor=Exception.class)
    Object backup()throws Exception{
        String name=snapshot();
        db.audit(WebConfig.uid(),"创建数据库备份","settings",1,name);
        return ok(map("name",name));
    }
    String snapshot()throws Exception{
        state(busy.compareAndSet(false,true),"已有备份正在进行");
        try{
            var folder=Files.createDirectories(CampusApplication.ROOT.resolve("backups"));
            String name=db.jdbc.queryForObject("SELECT DATABASE()",String.class)+"-"+System.currentTimeMillis()+"-"+token().substring(0,6)+".sql";
            Path temp=Files.createTempFile(folder,"snapshot-",".part");
            try{
                String schema=Bootstrap.sql("01-schema.sql");
                var tables=java.util.regex.Pattern.compile("CREATE TABLE IF NOT EXISTS `([a-z_]+)`").matcher(schema);
                List<String> avatars=new ArrayList<>();
                int count=0;
                try(var out=Files.newBufferedWriter(temp)){
                    out.write("-- 只在空库恢复。会话不导出。\n"+schema+"\nSTART TRANSACTION;\n");
                    while(tables.find()){
                        count++;
                        String table=tables.group(1);
                        if(table.equals("sessions"))continue;
                        int cursor=0;
                        while(true){
                            var rows=db.all("SELECT * FROM `"+table+"` WHERE id>? ORDER BY id LIMIT "+(table.equals("images")?1:200),cursor);
                            if(rows.isEmpty())break;
                            for(var row:rows){
                                cursor=id(row.get("id"));
                                if(table.equals("users")&&row.get("avatar")!=null){
                                    avatars.add("UPDATE users SET avatar="+literal(row.get("avatar"))+" WHERE id="+cursor+";\n");
                                    row.put("avatar",null);
                                }
                                out.write("INSERT INTO `"+table+"` (`"+String.join("`,`",row.keySet())+"`) VALUES ("+
                                    String.join(",",row.values().stream().map(BackupController::literal).toList())+");\n");
                            }
                        }
                    }
                    state(count==27,"请核对备份结构");
                    for(String s:avatars)out.write(s);
                    out.write("COMMIT;\n");
                }
                Files.move(temp,folder.resolve(name));
                return name;
            }finally{Files.deleteIfExists(temp);}
        }finally{busy.set(false);}
    }
}

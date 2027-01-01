package com.qinghe.campus;

import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static com.qinghe.campus.Values.*;
import java.nio.file.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.io.ClassPathResource;
import org.springframework.security.crypto.password.Pbkdf2PasswordEncoder;
import org.bouncycastle.crypto.generators.SCrypt;

@Service
class Bootstrap implements ApplicationRunner {
    final Db db;
    @Value("${campus.demo:false}") boolean demo;
    @Value("${ADMIN_PASSWORD:}") String password;
    @Value("${WX_APP_ID:}") String wechatAppId;
    @Value("${WX_APP_SECRET:}") String wechatSecret;
    @Value("${server.address}") String bind;
    private final Pbkdf2PasswordEncoder encoder=Pbkdf2PasswordEncoder.defaultsForSpringSecurity_v5_8();
    Bootstrap(Db db){this.db=db;}
    boolean isDemo(){return demo;}

    String hash(String value){return "{pbkdf2}"+encoder.encode(value);}
    boolean matches(String value,String encoded){
        if(encoded.startsWith("{pbkdf2}"))return encoder.matches(value,encoded.substring(8));
        if(!encoded.matches("[a-f0-9]{64}:[a-f0-9]{128}"))return false;
        // Original Node scrypt stored its hex salt as UTF-8 text.
        byte[] actual=SCrypt.generate(value.getBytes(StandardCharsets.UTF_8),
            encoded.substring(0,64).getBytes(StandardCharsets.UTF_8),16384,8,1,64);
        return MessageDigest.isEqual(actual,HexFormat.of().parseHex(encoded.substring(65)));
    }
    static String sql(String name){
        try{return new ClassPathResource("sql/"+name).getContentAsString(StandardCharsets.UTF_8);}
        catch(Exception e){throw new IllegalStateException("无法读取 SQL 模板",e);}
    }
    @Override @Transactional(rollbackFor=Exception.class)
    public void run(ApplicationArguments args)throws Exception{
        if(demo&&!Set.of("localhost","127.0.0.1","::1").contains(bind))throw new IllegalStateException("演示模式只允许本机");
        if(demo&&!new ClassPathResource("web/preview/index.html").exists())
            throw new IllegalStateException("发布包不支持演示模式");
        if(!demo&&(!wechatAppId.matches("wx[0-9a-fA-F]{16}")||wechatSecret.isBlank()))
            throw new IllegalStateException("正式环境需在服务端配置有效的 WX_APP_ID 与 WX_APP_SECRET");
        var tables=java.util.regex.Pattern.compile("CREATE TABLE IF NOT EXISTS `([a-z_]+)`").matcher(sql("01-schema.sql"));
        Set<String> existing=new HashSet<>(db.jdbc.queryForList(
            "SELECT table_name FROM information_schema.tables WHERE table_schema=DATABASE() AND ENGINE='InnoDB'",String.class));
        while(tables.find())if(!existing.contains(tables.group(1)))throw new IllegalStateException("请先导入 01-schema.sql，缺少表 "+tables.group(1));
        if(!demo&&db.one("SELECT id FROM users WHERE openid LIKE 'demo:%' LIMIT 1")!=null)
            throw new IllegalStateException("检测到演示用户。正式环境请连接独立正式库");
        long now=System.currentTimeMillis();
        if(db.count("SELECT count(*) FROM admins")==0){
            if(demo){
                Path file=CampusApplication.ROOT.resolve("data/demo-admin.txt");
                Files.createDirectories(file.getParent());
                if(!Files.exists(file))Files.writeString(file,token().substring(0,18),StandardOpenOption.CREATE_NEW);
                password=Files.readString(file).strip();
            }
            if(password.length()<10||password.length()>128)throw new IllegalStateException("请配置 10 至 128 位 ADMIN_PASSWORD");
            int admin=db.insert("admins",map("username","admin","passwordHash",hash(password),"created",now));
            if(demo&&db.count("SELECT COUNT(*) FROM announcements")==0){
                db.run("INSERT INTO announcements(title,content,category,status,top,publishAt,adminId,publisher,created,updated) VALUES(?,?,'SERVICE','PUBLISHED',1,?,?,?,?,?)",
                  "校园跑腿服务指南","请在校内公共区域交接物品，取件码请填写在专用栏。遇到争议可以在订单详情页提交反馈。",now,admin,admin,now,now);
            }
        }
        password="";
        if(db.count("SELECT count(*) FROM categories")==0){
            int sort=0;
            for(String code:List.of("EXPRESS","PURCHASE","DELIVERY"))
                db.run("INSERT INTO categories(code,scene,name,sort,created,updated) VALUES(?,?,?,?,?,?)",code,code,
                  List.of("代取快递","代买商品","代送物品").get(sort),++sort,now,now);
        }
        if(demo){
            int i=0;
            for(String name:List.of("林小满","陈一舟","许知夏")){
                i++;
                String openid="demo:"+i;
                if(db.one("SELECT id FROM users WHERE openid=?",openid)!=null)continue;
                int uid=db.insert("users",map("openid",openid,"nickname",name,"phone","1380000000"+i,
                    "campus","主校区","area",i==2?"南区":"北区","created",now,"updated",now));
                db.run("INSERT INTO applications(userId,status,created,handled,reason) VALUES(?,'APPROVED',?,?,'演示账号预置认证')",uid,now,now);
            }
        }
        org.slf4j.LoggerFactory.getLogger(getClass()).info("青禾 Java 后端已就绪 · MySQL {} · {}",
            db.jdbc.queryForObject("SELECT DATABASE()",String.class),demo?"本地演示":"正式环境");
    }
}

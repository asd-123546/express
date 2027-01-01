package com.qinghe.campus;

import java.util.*;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import static com.qinghe.campus.Values.*;
import static com.qinghe.campus.WebConfig.uid;
import java.net.*;
import java.net.http.*;
import java.time.Duration;
import java.nio.charset.StandardCharsets;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.scheduling.annotation.Scheduled;

@RestController
@RequestMapping("/api")
class AuthController {
    private final Db db;
    private final CampusMapper mapper;
    private final Bootstrap cfg;
    private final TransactionTemplate tx;
    private final String dummy;
    @Value("${WX_APP_ID:}") String appId;
    @Value("${WX_APP_SECRET:}") String secret;
    private record Attempts(int count,long until){}
    private final Map<String,Attempts> attempts=new java.util.concurrent.ConcurrentHashMap<>();

    AuthController(Db db,CampusMapper mapper,Bootstrap cfg,TransactionTemplate tx){
        this.db=db;this.mapper=mapper;this.cfg=cfg;this.tx=tx;dummy=cfg.hash(token());
    }
    @GetMapping("/config")
    Object config(){
        var info=map("demo",cfg.isDemo(),"database","mysql","backend","spring-boot");
        if(!cfg.isDemo())info.put("appId",appId);
        return ok(info);
    }

    private Object session(Map<String,Object> user,String role){
        if(num(user.get("enabled"))!=1)throw new Failure(401,"账号已被禁用");
        long expires=System.currentTimeMillis()+("admin".equals(role)?8:168)*3600000L;
        String token=token();
        db.run("INSERT INTO sessions(digest,role,account,expires) VALUES(?,?,?,?)",digest(token),role,user.get("id"),expires);
        if(role.equals("admin"))user=map("id",user.get("id"),"username",user.get("username"));
        return ok(map("user",user,"role",role,"token",token,"expires",expires));
    }
    private Object login(String openid,boolean newcomer){
        return tx.execute(s->{
            String query="SELECT "+USER_FIELDS+" FROM users WHERE openid=?";
            var existing=db.one(query,openid);
            if(existing!=null)return session(existing,"user");
            mapper.ensureUser(openid,newcomer?"周新雨":"青禾同学",newcomer?"13800000004":"",
                newcomer?"主校区":"",newcomer?"北区":"",System.currentTimeMillis());
            return session(db.get(query,openid),"user");
        });
    }
    @PostMapping("/auth/demo")
    Object demo(@RequestBody Map<String,Object> b){
        if(!cfg.isDemo())throw new Failure(404,"未启用演示模式");
        int i=integer(b.get("account"),1,4);
        return login("demo:"+i,i==4);
    }
    private static String encode(String s){return URLEncoder.encode(s,StandardCharsets.UTF_8);}
    @PostMapping("/auth/wechat-login")
    Object wechat(@RequestBody Map<String,Object> b){
        if(cfg.isDemo())throw new Failure(403,"演示环境仅支持演示账号");
        String code=text(b,"code",200);
        if(appId.isBlank()||secret.isBlank())throw new Failure(503,"服务端尚未配置微信登录");
        String openid;
        try{
            URI url=URI.create("https://api.weixin.qq.com/sns/jscode2session?appid="+encode(appId)+"&secret="+encode(secret)
                +"&js_code="+encode(code)+"&grant_type=authorization_code");
            var r=HttpClient.newHttpClient().send(HttpRequest.newBuilder(url).timeout(Duration.ofSeconds(8)).build(),HttpResponse.BodyHandlers.ofString());
            var wx=object(r.body());
            if(r.statusCode()!=200||!(wx.get("openid") instanceof String s)||s.isBlank())throw new Failure(400,"微信凭证无效，请重试");
            openid=s;
        }catch(Failure e){throw e;}catch(Exception e){throw new Failure(503,"暂时无法连接微信服务");}
        return login(openid,false);
    }
    @PostMapping("/admin/auth/login") @Transactional
    Object admin(@RequestBody Map<String,Object> b,HttpServletRequest request){
        String ip=request.getRemoteAddr();
        long now=System.currentTimeMillis();
        Attempts a=attempts.get(ip);
        if(a!=null&&a.count>=6&&a.until>now)throw new Failure(429,"登录失败次数过多，请稍后重试");
        var user=db.one("SELECT * FROM admins WHERE username=? FOR UPDATE",text(b,"username",50));
        boolean match=cfg.matches(text(b,"password",128),user==null?dummy:(String)user.get("passwordHash"));
        if(!match||user==null||num(user.get("enabled"))==0){
            attempts.compute(ip,(k,v)->v==null||v.until<now?new Attempts(1,now+300000):new Attempts(v.count+1,v.until));
            throw new Failure(401,"账号或密码错误，或已停用");
        }
        attempts.remove(ip);
        return session(user,"admin");
    }
    @PostMapping("/auth/logout")
    Object logout(@RequestHeader("Authorization") String auth){
        db.run("DELETE FROM sessions WHERE digest=?",digest(auth.substring(7)));return ok(null);
    }
    @PostMapping("/admin/password") @Transactional
    Object change(@RequestBody Map<String,Object> b){
        String old=text(b,"current",128),next=text(b,"next",128);
        var admin=db.get("SELECT passwordHash FROM admins WHERE id=? FOR UPDATE",uid());
        permit(cfg.matches(old,(String)admin.get("passwordHash")));
        check(next.length()>=10&&!next.equals(old),"新密码至少10位且不能与原密码相同");
        db.run("UPDATE admins SET passwordHash=? WHERE id=?",cfg.hash(next),uid());
        db.run("DELETE FROM sessions WHERE role='admin' AND account=?",uid());
        db.audit(uid(),"修改密码并注销全部会话","admins",uid(),"");
        return ok(null);
    }
    @Scheduled(fixedDelay=300000,initialDelay=300000)
    void cleanup(){
        long now=System.currentTimeMillis();
        attempts.values().removeIf(a->a.until<now);
        db.run("DELETE FROM sessions WHERE expires<=?",now);
    }
}

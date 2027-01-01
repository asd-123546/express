package com.qinghe.campus;

import static com.qinghe.campus.Values.*;
import java.io.IOException;
import java.util.*;
import jakarta.servlet.*;
import jakarta.servlet.http.*;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.config.annotation.*;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

@Configuration
class WebConfig implements WebMvcConfigurer {
    @Value("${campus.demo:false}") boolean demo;

    @Override public void addResourceHandlers(ResourceHandlerRegistry registry){
        registry.addResourceHandler("/admin/**").addResourceLocations("classpath:/web/admin/");
        if(demo){
            registry.addResourceHandler("/preview/**").addResourceLocations("classpath:/web/preview/");
            registry.addResourceHandler("/mini/**").addResourceLocations("classpath:/web/mini/");
        }
    }
    @Override public void addViewControllers(ViewControllerRegistry registry){
        registry.addRedirectViewController("/",demo?"/preview/":"/admin/");
        if(demo)registry.addRedirectViewController("/favicon.ico","/mini/icons/home-on.png");
        for(String path:demo?List.of("admin","preview"):List.of("admin")){
            registry.addRedirectViewController("/"+path,"/"+path+"/");
            registry.addViewController("/"+path+"/").setViewName("forward:/"+path+"/index.html");
        }
    }
    static void error(HttpServletResponse res,int code,String msg)throws IOException{
        res.setStatus(code);
        res.setContentType("application/json;charset=UTF-8");
        JSON.writeValue(res.getOutputStream(),response(code,msg,null));
    }
    @Bean SecurityFilterChain filter(HttpSecurity http,Db db,CampusMapper mapper)throws Exception{
        var tokens=new OncePerRequestFilter(){
            @Override protected void doFilterInternal(HttpServletRequest req,HttpServletResponse res,FilterChain chain)throws IOException,ServletException{
                String path=req.getServletPath();
                if(demo && !Set.of("127.0.0.1","localhost","[::1]").contains(req.getServerName())){
                    error(res,403,"演示模式仅限本机访问");return;
                }
                if(path.startsWith("/api/")){
                    int limit=path.equals("/api/files/images")?4200000:64000;
                    if(req.getContentLengthLong()>limit){error(res,413,"请求内容过大");return;}
                    if(req.getContentLengthLong()<0 && req.getHeader("Transfer-Encoding")!=null){error(res,411,"请提供内容长度");return;}
                    String auth=req.getHeader("Authorization");
                    if(auth!=null && auth.matches("Bearer [a-f0-9]{64}")){
                        var session=mapper.session(digest(auth.substring(7)),System.currentTimeMillis());
                        if(session!=null){
                            int uid=num(session.get("account"));
                            String role=(String)session.get("role");
                            String table=role.equals("admin")?"admins":"users";
                            if(db.count("SELECT COUNT(*) FROM "+table+" WHERE id=? AND enabled=1",uid)==1){
                                var principal=new UsernamePasswordAuthenticationToken(uid,null,List.of(new SimpleGrantedAuthority("ROLE_"+role)));
                                SecurityContextHolder.getContext().setAuthentication(principal);
                            }
                        }
                    }
                }
                if(path.startsWith("/admin/"))res.setHeader("Content-Security-Policy","default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'");
                chain.doFilter(req,res);
            }
        };
        return http.csrf(c->c.disable()).sessionManagement(s->s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .exceptionHandling(e->e.authenticationEntryPoint((r,s,x)->error(s,401,"登录已失效，请重新登录"))
                    .accessDeniedHandler((r,s,x)->error(s,403,"无权执行此操作")))
            .addFilterBefore(tokens,UsernamePasswordAuthenticationFilter.class)
            .authorizeHttpRequests(a->a
                .requestMatchers("/api/config","/api/auth/demo","/api/auth/wechat-login","/api/admin/auth/login").permitAll()
                .requestMatchers("/api/admin/**").hasRole("admin")
                .requestMatchers("/api/auth/logout","/api/files/images/*").authenticated()
                .requestMatchers("/api/**").hasRole("user").anyRequest().permitAll()).build();
    }
    static int uid(){return (int)SecurityContextHolder.getContext().getAuthentication().getPrincipal();}
    static boolean admin(){return SecurityContextHolder.getContext().getAuthentication().getAuthorities().contains(new SimpleGrantedAuthority("ROLE_admin"));}
}

@RestControllerAdvice
class Errors {
    private static final org.slf4j.Logger log=LoggerFactory.getLogger(Errors.class);
    @ExceptionHandler(Exception.class)
    ResponseEntity<?> handle(Exception e,HttpServletRequest request){
        int status=500;
        String message="系统繁忙，请稍后重试";
        if(e instanceof Failure f){status=f.status;message=f.getMessage();}
        else if(e instanceof org.springframework.dao.DuplicateKeyException){status=409;message="记录已存在，请刷新";}
        else if(e instanceof org.springframework.dao.PessimisticLockingFailureException){status=409;message="操作冲突，请刷新重试";}
        else if(e instanceof org.springframework.web.servlet.resource.NoResourceFoundException ||e instanceof org.springframework.web.servlet.NoHandlerFoundException){status=404;message="资源不存在";}
        else if(e instanceof org.springframework.web.ErrorResponse err){status=err.getStatusCode().value();message="请检查请求格式";}
        else if(e instanceof org.springframework.beans.TypeMismatchException || e instanceof org.springframework.http.converter.HttpMessageNotReadableException){status=400;message="请求格式有误";}
        if(status==403&&request.getServletPath().startsWith("/api/orders/")){
            var actor=SecurityContextHolder.getContext().getAuthentication();
            log.warn("订单访问被拒绝 account={} method={} route={}",actor==null?"unknown":actor.getName(),
                    request.getMethod(),request.getAttribute(org.springframework.web.servlet.HandlerMapping.BEST_MATCHING_PATTERN_ATTRIBUTE));
        }
        if(status>=500)log.error("{} {} {} {}",request.getMethod(),request.getRequestURI(),e.getClass().getSimpleName(),
                Arrays.stream(e.getStackTrace()).filter(x->x.getClassName().startsWith("com.qinghe")).limit(3).toList());
        return ResponseEntity.status(status).body(response(status,message,e instanceof Failure f?f.data:null));
    }
}

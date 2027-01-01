package com.qinghe.campus;

import org.springframework.context.annotation.Configuration;
import org.springframework.transaction.support.*;
import org.springframework.web.socket.*;
import org.springframework.web.socket.config.annotation.*;
import org.springframework.web.socket.handler.TextWebSocketHandler;
import org.springframework.web.socket.server.support.HttpSessionHandshakeInterceptor;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.http.server.*;
import static com.qinghe.campus.Values.*;

// Push an invalidation only. Chat contents are retrieved over the authorized round-specific HTTP endpoint.
@Configuration
@EnableWebSocket
class ChatSocket extends TextWebSocketHandler implements WebSocketConfigurer {
    private final Map<String,WebSocketSession> clients=new ConcurrentHashMap<>();
    private final Db db;
    ChatSocket(Db db){this.db=db;}
    @Override public void registerWebSocketHandlers(WebSocketHandlerRegistry registry){
        registry.addHandler(this,"/api/socket").addInterceptors(new HttpSessionHandshakeInterceptor(){
            @Override public boolean beforeHandshake(ServerHttpRequest r,ServerHttpResponse response,WebSocketHandler h,Map<String,Object> attrs){
                String bearer=r.getHeaders().getFirst("Authorization");
                if(bearer==null||!bearer.matches("Bearer [0-9a-f]{64}"))return false;
                attrs.put("uid",WebConfig.uid());attrs.put("digest",digest(bearer.substring(7)));return true;
            }
        }).setAllowedOrigins("https://servicewechat.com");
    }
    @Override public void afterConnectionEstablished(WebSocketSession s) throws java.io.IOException{
        // The HTTP upgrade may finish before this callback. Signal that subscription is live.
        synchronized(s){
            clients.put(s.getId(),s);
            try{s.sendMessage(new TextMessage("{\"event\":\"ready\"}"));}
            catch(java.io.IOException e){clients.remove(s.getId());throw e;}
        }
    }
    @Override public void afterConnectionClosed(WebSocketSession s,CloseStatus status){clients.remove(s.getId());}
    void afterCommit(int uid,int order){
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization(){
            @Override public void afterCommit(){
                for(var socket:clients.values()){
                    var attrs=socket.getAttributes();
                    if(!Objects.equals(uid,attrs.get("uid")))continue;
                    try{
                        if(db.one("SELECT account FROM sessions WHERE digest=? AND role='user' AND account=? AND expires>?",
                                attrs.get("digest"),uid,System.currentTimeMillis())==null){socket.close();continue;}
                        synchronized(socket){socket.sendMessage(new TextMessage(json(map("event","message","orderId",order))));}
                    }catch(Exception e){clients.remove(socket.getId());}
                }
            }
        });
    }
}

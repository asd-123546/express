package com.qinghe.campus;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.time.*;
import java.util.*;
import static java.util.Objects.*;

final class Values {
    static final ObjectMapper JSON=new ObjectMapper();
    static final ZoneId ZONE=ZoneId.of("Asia/Shanghai");
    static final SecureRandom RANDOM=new SecureRandom();
    static final String USER_FIELDS="id,nickname,phone,avatar,campus,area,enabled,created";
    static final String MASKED="CASE WHEN phone<>'' THEN CONCAT(substr(phone,1,3),'****',substr(phone,-4)) ELSE '' END AS phone";
    static final String PUBLIC_USER="id,nickname,"+MASKED+",campus,area,enabled,created";
    static final String LIVE="status='PUBLISHED' AND publishAt<=? AND (expireAt IS NULL OR expireAt>?)";
    static final Set<String> ACTIVE=Set.of("ACCEPTED","IN_PROGRESS","WAIT_CONFIRM");
    static final class Failure extends RuntimeException{
        final int status;
        final Map<String,Object> data;
        Failure(int status,String message){this(status,message,null);}
        Failure(int status,String message,Map<String,Object> data){super(message);this.status=status;this.data=data;}
    }
    static void check(boolean ok,String message){if(!ok)throw new Failure(400,message);}
    static void permit(boolean ok){if(!ok)throw new Failure(403,"无权执行此操作");}
    static void state(boolean ok,String message){if(!ok)throw new Failure(409,message);}
    static void state(boolean ok){state(ok,"订单状态已变化，请刷新");}
    static <T> T found(T x){if(x==null)throw new Failure(404,"记录不存在或已不可用");return x;}
    static Map<String,Object> map(Object... fields){
        Map<String,Object> r=new LinkedHashMap<>();
        for(int i=0;i<fields.length;i+=2)r.put((String)fields[i],fields[i+1]);
        return r;
    }
    static String str(Object value,int max,boolean required){
        if(value==null&&!required)return "";
        check(value instanceof String,"请检查输入格式");
        String s=((String)value).strip();
        check((!required||!s.isEmpty())&&s.length()<=max&&!s.matches("(?s).*[\\x00-\\x08\\x0b\\x0c\\x0e-\\x1f].*"),"请检查输入内容和长度");
        return s;
    }
    static String text(Map<String,?> b,String key,int max){return str(b.get(key),max,true);}
    static String opt(Map<String,?> b,String key,int max){return str(b.get(key),max,false);}
    static int integer(Object value,int min,int max){
        try{
            String s=String.valueOf(value);
            if(s.matches("[0-9]+")){
                int n=Integer.parseInt(s);
                if(n>=min&&n<=max)return n;
            }
        }catch(NumberFormatException ignored){}
        throw new Failure(400,"编号或数值超出范围");
    }
    static int id(Object value){return integer(value,1,Integer.MAX_VALUE);}
    static int num(Object n){return n==null?0:((Number)n).intValue();}
    static long millis(Object n){return n==null?0:((Number)n).longValue();}
    static int flag(Object v){return v instanceof Boolean b?(b?1:0):integer(v,0,1);}
    static String choice(Object v,String... options){
        check(v instanceof String && Arrays.asList(options).contains(v),"请选择有效选项");
        return (String)v;
    }
    // 统一全角字符和常见分隔符，避免公开文本和通知意外暴露联系方式或取件码。
    private static final java.util.regex.Pattern PRIVATE_TEXT=java.util.regex.Pattern.compile(
        "(?<![0-9])1[3-9][0-9]{9}(?![0-9])|(?:取件码|取货码|提货码|取餐码)(?:为|是)?[:：]?[a-z0-9]*[0-9]");
    static String publicText(String text){
        return java.text.Normalizer.normalize(text,java.text.Normalizer.Form.NFKC)
                .replaceAll("[\\s\\p{Z}\\p{Cf}()\\-‐‑–—.]+","").toLowerCase(Locale.ROOT);
    }
    static boolean sensitive(String text){return PRIVATE_TEXT.matcher(publicText(text)).find();}
    static String phone(Object v){
        check(v instanceof String && v.toString().matches("1[3-9][0-9]{9}"),"请填写正确的11位手机号");return v.toString();
    }
    static String contact(Object v){
        String s=str(v,30,true);
        check(s.matches("[\\p{L} ·.]+"),"请输入正确的联系人姓名");return s;
    }
    static Integer money(Object v){
        if(v==null||"".equals(v))return null;
        check(v.toString().matches("\\d{1,7}(\\.\\d{1,2})?"),"金额须为非负数，最多两位小数");
        return new BigDecimal(v.toString()).movePointRight(2).intValueExact();
    }
    static Long time(Object v){
        if(v==null||"".equals(v)||Integer.valueOf(0).equals(v))return null;
        check((v instanceof Long||v instanceof Integer)&&millis(v)>0&&millis(v)<4102444800000L,"时间格式不正确");
        return millis(v);
    }
    static long start(LocalDate date){return date.atStartOfDay(ZONE).toInstant().toEpochMilli();}
    record Dates(long from,long to){}
    static Dates dates(Map<String,?> q){
        try{
            String a=opt(q,"from",10),b=opt(q,"to",10);
            long from=a.isBlank()?0:start(LocalDate.parse(a)),to=b.isBlank()?4102444800000L:start(LocalDate.parse(b).plusDays(1));
            check(from<to,"开始日期不能晚于结束日期");return new Dates(from,to);
        }catch(DateTimeException e){throw new Failure(400,"日期格式不正确");}
    }
    static String token(){byte[] bytes=new byte[32]; RANDOM.nextBytes(bytes);return HexFormat.of().formatHex(bytes);}
    static String no(String prefix){return prefix+Long.toString(System.currentTimeMillis(),36).toUpperCase(Locale.ROOT)+token().substring(0,10).toUpperCase(Locale.ROOT);}
    static String digest(String v){
        try{return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(v.getBytes(StandardCharsets.UTF_8)));}
        catch(NoSuchAlgorithmException e){throw new IllegalStateException(e);}
    }
    static String json(Object data){
        try{return JSON.writeValueAsString(data);}catch(Exception e){throw new IllegalStateException(e);}
    }
    static Map<String,Object> object(Object data){
        try{return JSON.readValue(data.toString(),new TypeReference<Map<String,Object>>(){});}
        catch(Exception e){throw new IllegalStateException("数据格式无效",e);}
    }
    static Map<String,Object> ok(Object data){return response(0,"成功",data);}
    static Map<String,Object> response(int code,String message,Object data){
        return map("code",code,"message",message,"data",data,"timestamp",System.currentTimeMillis());
    }
}

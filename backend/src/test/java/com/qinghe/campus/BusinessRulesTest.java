package com.qinghe.campus;

import static com.qinghe.campus.Values.*;
import static org.junit.jupiter.api.Assertions.*;
import java.util.Map;
import java.util.List;
import org.junit.jupiter.api.Test;

class BusinessRulesTest {
    @Test void scoreAndDeadline(){
        long now=1800000000000L;
        var p=new Recommendation.Profile("主校区","南区",0,Map.of(1,4,2,2),4,1,500.0,PolicyService.DEFAULTS);
        var model=map("categoryId",2,"created",now-600000,"expected",now+2400000,"campus","主校区","area","南区","reward",500);
        Recommendation.score(model,p,now);
        assertEquals(80.0,model.get("score"));
        assertEquals(Map.of("region",100,"preference",50.0,"time",70,"reward",100,"fresh",85),model.get("factors"));
        for(int[] boundary:new int[][]{{61,90},{60,70},{30,70},{15,50},{5,20},{2,0}}){
            model.put("expected",now+boundary[0]*60000L);
            Recommendation.score(model,p,now);
            assertEquals(boundary[1],((Map<?,?>)model.get("factors")).get("time"));
        }
    }
    @Test void neutralScoresWhenHistoryIsMissing(){
        var p=new Recommendation.Profile("","",0,Map.of(),0,0,null,PolicyService.DEFAULTS);
        var row=map("categoryId",1,"created",1000L);
        Recommendation.score(row,p,1000L);
        assertEquals(Map.of("region",60,"preference",60.0,"time",60,"reward",60,"fresh",100),row.get("factors"));
        assertEquals(64.0,row.get("score"));
    }
    @Test void rankingFailurePreservesVisibilityAndPaging(){
        String filter="SELECT * FROM orders WHERE publisherId<>? AND categoryId=?";
        var query=Map.of("pageNum","2","pageSize","1");
        Db db=new Db(null){
            @Override Map<String,Object> get(String sql,Object... args){return map("id",7);}
            @Override List<Map<String,Object>> all(String sql,Object... args){return List.of(map("id",9));}
            @Override Map<String,Object> one(String sql,Object... args){throw new IllegalStateException("preference unavailable");}
            @Override Map<String,Object> page(Map<String,String> q,String sql,String order,Object... args){
                assertEquals(query,q);
                assertEquals(filter,sql);
                assertEquals("created DESC,id DESC",order);
                assertArrayEquals(new Object[]{7,2},args);
                return map("records",List.of(map("id",9)),"pageNum",2,"pageSize",1,"total",2);
            }
        };
        var policy=new PolicyService(db,null){
            @Override void eligible(Map<String,Object> user){assertEquals(7,user.get("id"));}
        };
        var r=new Recommendation(db,policy).list(7,query,filter,List.of(7,2),1000);
        assertEquals(true,r.get("fallback"));
        assertEquals(2,r.get("pageNum"));
        assertEquals(List.of(map("id",9)),r.get("records"));
    }
    @Test void publicTextCheck(){
        assertTrue(sensitive("联系 １３８-００００-０００１"));
        assertTrue(sensitive("取件码为 AB-1001"));
        assertFalse(sensitive("请在驿站服务台出示取件码，注意保护个人信息。"));
    }
    @Test void publicPlaces(){
        assertEquals("松园公寓2栋",OrderService.brief("松园公寓2栋603"));
        assertEquals("北门驿站",OrderService.brief("北门驿站 302室"));
        assertEquals("详细地点接单后可见",OrderService.brief("房间703"));
        assertEquals("",OrderService.region("302寝室"));
    }
    @Test void moneyUsesCents(){
        assertEquals(850,money("8.50"));
        assertEquals(1,money("0.01"));
        assertNull(money(""));
        assertThrows(Failure.class,()->money("-1"));
        assertThrows(Failure.class,()->money("1.001"));
    }
}

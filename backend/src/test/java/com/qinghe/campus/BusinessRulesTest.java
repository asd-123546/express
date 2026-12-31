package com.qinghe.campus;

import static com.qinghe.campus.Values.*;
import static org.junit.jupiter.api.Assertions.*;
import java.util.Map;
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

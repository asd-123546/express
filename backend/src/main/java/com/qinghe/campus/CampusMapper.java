package com.qinghe.campus;

import org.apache.ibatis.annotations.*;
import java.util.Map;

@Mapper
interface CampusMapper {
    @Select("SELECT account,role FROM sessions WHERE digest=#{digest} AND expires>#{now}")
    Map<String,Object> session(@Param("digest") String digest,@Param("now") long now);

    @Select("SELECT * FROM orders WHERE id=#{id} FOR UPDATE")
    Map<String,Object> lockOrder(int id);

    @Select("SELECT id,nickname,phone,campus,area,enabled FROM users WHERE id=#{id} FOR UPDATE")
    Map<String,Object> lockUser(int id);

    @Insert("""
        INSERT INTO users(openid,nickname,phone,campus,area,created,updated)
        VALUES(#{openid},#{name},#{phone},#{campus},#{area},#{now},#{now})
        ON DUPLICATE KEY UPDATE id=id
        """)
    void ensureUser(@Param("openid") String openid,@Param("name") String name,@Param("phone") String phone,
                    @Param("campus") String campus,@Param("area") String area,@Param("now") long now);

    @Select("SELECT count(*) FROM orders WHERE runnerId=#{uid} AND status IN ('ACCEPTED','IN_PROGRESS','WAIT_CONFIRM')")
    int active(int uid);

    @Update("""
        UPDATE orders SET status='ACCEPTED',runnerId=#{uid},round=round+1,updated=#{now}
        WHERE id=#{id} AND status='PENDING' AND publisherId<>#{uid}
          AND (expected IS NULL OR expected>#{now})
          AND EXISTS(SELECT 1 FROM users WHERE id=orders.publisherId AND enabled=1)
        """)
    int claim(@Param("id") int id,@Param("uid") int uid,@Param("now") long now);

    @Select("SELECT balance FROM credits WHERE userId=#{uid} ORDER BY id DESC LIMIT 1")
    Integer balance(int uid);

    @Select("SELECT status FROM applications WHERE userId=#{uid} ORDER BY id DESC LIMIT 1")
    String verification(int uid);
}

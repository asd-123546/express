package com.qinghe.campus;

import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.core.env.StandardEnvironment;
import org.springframework.core.env.MapPropertySource;

// Offline maintenance: no web server, scheduled jobs, account creation or data seeding.
final class DatabaseTool {
    static void run(Map<String,Object> settings,boolean backup)throws Exception{
        var env=new StandardEnvironment();
        env.getPropertySources().addLast(new MapPropertySource("campus-local",settings));
        boolean demo=Boolean.parseBoolean(env.getProperty("campus.demo","false"));
        try(var source=new CampusApplication().dataSource(env.getProperty("MYSQL_HOST","127.0.0.1"),
            env.getProperty("MYSQL_PORT",Integer.class,3306),env.getProperty("MYSQL_USER",""),env.getProperty("MYSQL_PASSWORD",""),
            env.getProperty("MYSQL_DEMO_DATABASE","qinghe_demo"),env.getProperty("MYSQL_DATABASE","qinghe_campus"),demo,
            env.getProperty("MYSQL_SERVER_PUBLIC_KEY",""),env.getProperty("MYSQL_SSL_CA",""))){
            source.setMaximumPoolSize(1);
            source.setConnectionInitSql("SET time_zone='+08:00'");
            var db=new Db(new JdbcTemplate(source));
            var tx=new TransactionTemplate(new DataSourceTransactionManager(source));
            tx.setReadOnly(true);
            tx.setIsolationLevel(TransactionDefinition.ISOLATION_REPEATABLE_READ);
            tx.executeWithoutResult(s->{
                String check=Bootstrap.sql("02-order-check.sql").strip().replaceFirst(";$","");
                var info=db.get("""
                    SELECT DATABASE() db,VERSION() mysqlVersion,(SELECT COUNT(*) FROM users) usersTotal,
                    (SELECT COUNT(*) FROM orders) ordersTotal,(SELECT COUNT(*) FROM income WHERE status='VALID') bills,
                    (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_type='BASE TABLE') tableCount
                    """);
                long issues=db.count("SELECT COUNT(*) FROM ("+check+") AS verified WHERE issue IS NOT NULL");
                info.put("issues",issues);
                System.out.println(Values.json(info));
                if(backup){
                    try{System.out.println("backups/"+new BackupController(db).snapshot());}
                    catch(Exception e){throw new IllegalStateException("备份失败",e);}
                }
                if(issues>0)throw new IllegalStateException("订单存在异常，请进入管理后台核验");
            });
        }
    }
}

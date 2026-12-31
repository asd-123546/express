package com.qinghe.campus;

import java.nio.file.*;
import java.util.*;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.autoconfigure.security.servlet.UserDetailsServiceAutoConfiguration;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.context.annotation.Bean;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.properties.ConfigurationProperties;
import com.zaxxer.hikari.HikariDataSource;
import io.swagger.v3.oas.models.*;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.security.*;

@EnableScheduling
@SpringBootApplication(exclude=UserDetailsServiceAutoConfiguration.class)
public class CampusApplication {
    static final Path ROOT=Path.of(Files.isRegularFile(Path.of("pom.xml")) && Files.isDirectory(Path.of("../database"))?"..":".").toAbsolutePath().normalize();

    public static void main(String[] args) throws Exception {
        // Only read known keys. Process-level settings win over local files.
        Map<String,Object> settings=new HashMap<>();
        for (String name:List.of(".env.mysql",".env")) {
            Path p=ROOT.resolve(name);
            if (!Files.isRegularFile(p)) continue;
            for (String line:Files.readAllLines(p)) {
                String[] kv=line.replace("\uFEFF","").strip().split("=",2);
                if(kv.length!=2 || !kv[0].matches("MYSQL_[A-Z_]+|WX_APP_ID|WX_APP_SECRET|ADMIN_PASSWORD|PORT"))continue;
                String v=kv[1].strip();
                if(v.length()>=2 && (v.startsWith("\"")&&v.endsWith("\"")||v.startsWith("'")&&v.endsWith("'")))v=v.substring(1,v.length()-1);
                if(!v.isEmpty())settings.putIfAbsent(kv[0],v);
            }
        }
        if(Arrays.asList(args).contains("--demo"))settings.put("campus.demo","true");
        if(Arrays.asList(args).contains("--check")||Arrays.asList(args).contains("--backup")){
            DatabaseTool.run(settings,Arrays.asList(args).contains("--backup"));
            return;
        }
        SpringApplication app=new SpringApplication(CampusApplication.class);
        app.setDefaultProperties(settings);
        app.run(args);
    }

    @Bean @ConfigurationProperties("spring.datasource.hikari")
    HikariDataSource dataSource(@Value("${MYSQL_HOST:127.0.0.1}") String host,
            @Value("${MYSQL_PORT:3306}") int port,@Value("${MYSQL_USER:}") String username,
            @Value("${MYSQL_PASSWORD:}") String password,@Value("${MYSQL_DEMO_DATABASE:qinghe_demo}") String sandbox,
            @Value("${MYSQL_DATABASE:qinghe_campus}") String formal,@Value("${campus.demo:false}") boolean demo,
            @Value("${MYSQL_SERVER_PUBLIC_KEY:}") String key,@Value("${MYSQL_SSL_CA:}") String ca) throws Exception {
        String schema=demo?sandbox:formal;
        if(username.isBlank()||password.isEmpty())throw new IllegalStateException("请在项目根目录 .env.mysql 填写 MYSQL_USER 和 MYSQL_PASSWORD");
        if(!schema.matches("[A-Za-z][A-Za-z0-9_]{0,63}")||formal.equalsIgnoreCase(sandbox)
            || !host.matches("[a-zA-Z0-9.-]+")||port<1||port>65535)throw new IllegalStateException("请核对 MySQL 地址和库名，演示库与正式库须分开");
        HikariDataSource ds=new HikariDataSource();
        ds.setJdbcUrl("jdbc:mysql://"+host+":"+port+"/"+schema);
        ds.setUsername(username);
        ds.setPassword(password);
        ds.addDataSourceProperty("characterEncoding","UTF-8");
        ds.addDataSourceProperty("connectionTimeZone","Asia/Shanghai");
        ds.addDataSourceProperty("tinyInt1isBit","false");
        boolean local=host.equals("127.0.0.1")||host.equalsIgnoreCase("localhost");
        ds.addDataSourceProperty("sslMode",local && ca.isEmpty()?"PREFERRED":"VERIFY_IDENTITY");
        if(!key.isBlank())ds.addDataSourceProperty("serverRSAPublicKeyFile",key);
        if(!ca.isBlank()){
            var store=java.security.KeyStore.getInstance("PKCS12");
            store.load(null,null);
            try(var input=Files.newInputStream(Path.of(ca))){
                var certs=java.security.cert.CertificateFactory.getInstance("X.509").generateCertificates(input);
                for(var cert:certs)store.setCertificateEntry("ca"+store.size(),cert);
            }
            var file=Files.createTempFile("qinghe-ca-",".p12");
            file.toFile().deleteOnExit();
            String pass=Values.token();
            try(var out=Files.newOutputStream(file)){store.store(out,pass.toCharArray());}
            ds.addDataSourceProperty("trustCertificateKeyStoreUrl",file.toUri().toString());
            ds.addDataSourceProperty("trustCertificateKeyStoreType","PKCS12");
            ds.addDataSourceProperty("trustCertificateKeyStorePassword",pass);
        }
        return ds;
    }

    @Bean OpenAPI apiDocs(){
        return new OpenAPI().info(new Info().title("青禾校园跑腿").version("2.0"))
            .components(new Components().addSecuritySchemes("token",new SecurityScheme().type(SecurityScheme.Type.HTTP).scheme("bearer")))
            .addSecurityItem(new SecurityRequirement().addList("token"));
    }
}

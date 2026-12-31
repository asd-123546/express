-- 在 Navicat 的 MySQL 连接中新建查询，执行一次。正式环境须另建 qinghe_campus。
CREATE DATABASE IF NOT EXISTS qinghe_demo
  DEFAULT CHARACTER SET utf8mb4
  DEFAULT COLLATE utf8mb4_0900_bin;
USE qinghe_demo;
SELECT DATABASE() AS selected_database, VERSION() AS mysql_version;

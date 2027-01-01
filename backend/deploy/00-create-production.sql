-- 新服务器首次安装。若该库已存在，停止并核对库名，切勿覆盖现有业务。
CREATE DATABASE qinghe_campus
  DEFAULT CHARACTER SET utf8mb4
  DEFAULT COLLATE utf8mb4_0900_bin;
USE qinghe_campus;
SELECT DATABASE() AS selected_database, VERSION() AS mysql_version;

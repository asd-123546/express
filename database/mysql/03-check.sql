-- 在 Navicat 选中目标库后执行，只读。时间按北京时间显示。
SET SESSION time_zone = '+08:00';
SELECT DATABASE() AS current_db, VERSION() AS mysql_version,
  (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_type='BASE TABLE') AS table_count,
  (SELECT COUNT(*) FROM information_schema.referential_constraints WHERE constraint_schema=DATABASE()) AS foreign_keys;
SELECT id, name, scene, enabled FROM categories ORDER BY sort,id;
SELECT o.no AS 订单号, o.title AS 标题, o.status AS 订单状态,
       p.nickname AS 发布者, r.nickname AS 接单人, o.reward/100 AS 约定报酬元,
       i.status AS 账单状态, v.rating AS 评价星级, FROM_UNIXTIME(o.created/1000) AS 发布时间
FROM orders o
JOIN users p ON o.publisherId=p.id
LEFT JOIN users r ON o.runnerId=r.id
LEFT JOIN income i ON i.orderId=o.id
LEFT JOIN evaluations v ON v.orderId=o.id
ORDER BY o.created DESC,o.id DESC LIMIT 20;

-- 默认查看最新订单。也可把下一句改成 SET @order_no='小程序显示的订单号';
SET @order_no=(SELECT no FROM orders ORDER BY created DESC,id DESC LIMIT 1);
SELECT o.no, e.role, e.previous, e.status, e.title, FROM_UNIXTIME(e.created/1000) AS event_time
FROM orders o JOIN events e ON o.id=e.orderId WHERE o.no=@order_no ORDER BY e.id;
SELECT COUNT(*) AS valid_count, SUM(amount)/100 AS total_yuan
FROM income WHERE status='VALID';

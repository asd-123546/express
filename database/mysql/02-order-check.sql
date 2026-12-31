-- 只读核验。每个订单一行，不取联系人、取件码、聊天正文或图片。
-- 状态流转以最新一次状态发生变化的事件为准。上传凭证和评价不改变状态。
WITH facts AS (
  SELECT o.id, o.no, o.status, o.round, o.scene, o.runnerId, o.publisherId, o.reward,
         o.created, o.completed, e.status AS lastStatus, e.role AS completionRole,
         i.status AS billStatus, i.amount AS billAmount, i.runnerId AS payee,
         i.completed AS billedAt, i.no AS billNo, v.rating,
         v.publisherId AS reviewer, v.runnerId AS reviewed,
         (SELECT COUNT(*) FROM events WHERE orderId=o.id) AS eventCount,
         (SELECT COUNT(*) FROM attachments a
          WHERE a.orderId=o.id AND a.round=o.round AND a.type='PICKUP'
            AND NOT EXISTS (SELECT 1 FROM removed_proofs r WHERE r.id=a.id)) AS pickups,
         (SELECT COUNT(*) FROM attachments a
          WHERE a.orderId=o.id AND a.round=o.round AND a.type='DELIVERY'
            AND NOT EXISTS (SELECT 1 FROM removed_proofs r WHERE r.id=a.id)) AS deliveries
  FROM orders o
  LEFT JOIN events e ON e.id=(
    SELECT id FROM events WHERE orderId=o.id AND NOT (previous <=> status) ORDER BY id DESC LIMIT 1
  )
  LEFT JOIN income i ON i.orderId=o.id
  LEFT JOIN evaluations v ON v.orderId=o.id
)
SELECT id, no, status, round, created, eventCount, pickups, deliveries, billStatus, billAmount, rating,
       CASE
         WHEN NOT (lastStatus <=> status) THEN '状态与时间线不一致'
         WHEN status IN ('ACCEPTED','IN_PROGRESS','WAIT_CONFIRM','COMPLETED') AND runnerId IS NULL THEN '缺少接单人'
         WHEN status IN ('PENDING','EXPIRED') AND runnerId IS NOT NULL THEN '仍绑定接单人'
         WHEN status IN ('WAIT_CONFIRM','COMPLETED') AND
              (deliveries=0 OR (scene='EXPRESS' AND pickups=0)) THEN '缺少本轮凭证'
         WHEN status='COMPLETED' AND completed IS NULL THEN '缺少完成时间'
         WHEN status='COMPLETED' AND completionRole='USER' AND NOT (billStatus <=> 'VALID') THEN '发布者确认后缺少有效账单'
         WHEN billStatus='VALID' AND (status<>'COMPLETED' OR NOT (completionRole <=> 'USER')) THEN '不应产生有效账单'
         WHEN billStatus='REVERSED' AND status<>'CANCELLED' THEN '冲正状态不符'
         WHEN billStatus IS NOT NULL AND (billStatus NOT IN ('VALID','REVERSED') OR NOT (payee <=> runnerId)
              OR NOT (billAmount <=> reward) OR NOT (billNo <=> no) OR NOT (billedAt <=> completed)) THEN '账单与订单不一致'
         WHEN rating IS NOT NULL AND (NOT (reviewer <=> publisherId) OR NOT (reviewed <=> runnerId)
              OR completed IS NULL) THEN '评价与订单不一致'
         ELSE NULL
       END AS issue
FROM facts;

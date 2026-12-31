package com.mekong.parts.service;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;

@Service
public class PartsDirectorService {
    private final JdbcTemplate jdbc;

    public PartsDirectorService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public record Report(String asOf, LocalDate previousFrom,
                         List<Map<String, Object>> sales, List<Map<String, Object>> inventory,
                         List<Map<String, Object>> movements, List<Map<String, Object>> orders,
                         List<Map<String, Object>> waiting) {}

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Report read(LocalDate from, LocalDate to) {
        var zone = ZoneId.of("Asia/Ho_Chi_Minh");
        var now = ZonedDateTime.now(zone);
        long days = ChronoUnit.DAYS.between(from, to) + 1;
        if (days < 1 || days > 366 || to.isAfter(now.toLocalDate()) || from.getYear() < 1970) {
            throw new IllegalArgumentException("Chọn từ 1 đến 366 ngày đã bắt đầu, từ năm 1970.");
        }
        var previous = from.minusDays(days);
        var end = to.plusDays(1).atStartOfDay();
        // Same sources and timestamp conventions as PartAnalyticsService.
        // Workshop issues are warehouse movements, not proof of a sale.
        var sales = jdbc.queryForList("""
                select (s.created_at at time zone 'Asia/Ho_Chi_Minh')::date::text as day, 'POS' as channel, s.sale_id as receipt,
                       p.part_number as sku, p.part_name as name, i.quantity as qty,
                       i.total_price as amount, p.unit_cost * i.quantity as cost
                from public.part_counter_sales s
                join public.part_counter_sale_items i on i.sale_id = s.sale_id
                join public.parts p on p.part_id = i.part_id
                where s.created_at >= ? and s.created_at < ?
                union all
                select (o.updated_at + interval '7 hours')::date::text, o.order_type, o.order_id,
                       o.part_number, o.part_name, o.quantity, o.unit_price * o.quantity, p.unit_cost * o.quantity
                from public.part_customer_orders o join public.parts p on p.part_id = o.part_id
                where o.status = 'COMPLETED' and o.updated_at >= ? and o.updated_at < ?
                """, previous.atStartOfDay(zone).toOffsetDateTime(), end.atZone(zone).toOffsetDateTime(),
                previous.atStartOfDay().minusHours(7), end.minusHours(7));
        var inventory = jdbc.queryForList("""
                select p.part_number as sku, p.part_name as name, p.unit_cost as cost, p.unit,
                       p.min_safety_stock as minimum, i.warehouse_location as location,
                       i.quantity_on_hand as stock, i.quantity_reserved as held, i.quantity_available as available,
                       t.last_out::text as last_out, coalesce(t.after_start,0) as after_start,
                       coalesce(t.after_end,0) as after_end
                from public.parts p left join public.part_inventory i using(part_id)
                left join (
                    select part_id, max(created_at::date) filter(where transaction_type like 'OUTBOUND%') as last_out,
                           sum(quantity_changed) filter(where created_at >= ?) as after_start,
                           sum(quantity_changed) filter(where created_at >= ?) as after_end
                    from (select part_id, transaction_type, quantity_changed,
                                 case when transaction_type = 'INBOUND_PO' then created_at + interval '7 hours'
                                      else created_at end as created_at
                          from public.part_stock_transactions) dated group by part_id
                ) t using(part_id)
                order by p.part_number
                """, from.atStartOfDay(), end);
        var movements = jdbc.queryForList("""
                with dated as (
                    select *, case when transaction_type = 'INBOUND_PO' then created_at + interval '7 hours'
                                   else created_at end as local_at from public.part_stock_transactions
                )
                select t.local_at::text as stamp, t.transaction_type as kind, t.reference_number as ref,
                       p.part_number as sku, p.part_name as name, t.quantity_changed as qty,
                       t.balance_quantity as balance, t.performed_by as actor, t.warehouse_location as location,
                       case when t.transaction_type = 'OUTBOUND_WORKSHOP' then p.unit_cost
                            else t.unit_cost end as cost
                from dated t join public.parts p using(part_id)
                where t.local_at >= ? and t.local_at < ? order by t.local_at desc
                """, from.atStartOfDay(), end);
        var orders = jdbc.queryForList("""
                select o.po_number as po, o.order_status as state, o.expected_delivery_date::text as due,
                       (o.created_at + interval '7 hours')::date::text as day, p.part_number as sku,
                       p.part_name as name, i.quantity_ordered as qty, i.quantity_received as received,
                       i.target_job_card_id as job
                from public.parts_purchase_orders o
                join public.parts_po_items i using(po_id) join public.parts p using(part_id)
                where (o.created_at >= ? and o.created_at < ?) or o.order_status not in ('RECEIVED','CANCELLED')
                order by o.created_at desc, o.po_number
                """, from.atStartOfDay().minusHours(7), end.minusHours(7));
        var waiting = jdbc.queryForList("""
                select o.order_number as ref, o.part_number as sku, o.part_name as name, o.quantity as qty,
                       (o.created_at + interval '7 hours')::date::text as day, o.status as state
                from public.part_customer_orders o where o.status in ('PENDING','CONFIRMED')
                union all
                select r.job_card_id::text, i.part_number, p.part_name, i.quantity_reserved - i.quantity_issued,
                       r.created_at::date::text, 'HELD'
                from public.part_reservations r join public.part_reservation_items i using(reservation_id)
                join public.parts p using(part_id)
                where r.status = 'ACTIVE' and i.quantity_reserved > i.quantity_issued
                order by day
                """);
        return new Report(now.toOffsetDateTime().toString(), previous, sales, inventory, movements, orders, waiting);
    }
}

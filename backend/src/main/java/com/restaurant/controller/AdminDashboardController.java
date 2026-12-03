package com.restaurant.controller;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.DayOfWeek;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;

@RestController
@RequestMapping("/api/admin/dashboard")
@CrossOrigin(origins = "http://localhost:5175")
public class AdminDashboardController {

    private static final List<String> STATUSES = List.of(
            "PENDING_ACCEPTANCE", "ACCEPTED", "PREPARING", "READY",
            "REJECTED", "COMPLETED", "CANCELLED");

    private final JdbcTemplate jdbcTemplate;
    private final ZoneId reportingZone;

    public AdminDashboardController(
            JdbcTemplate jdbcTemplate,
            @Value("${app.reporting-zone:Asia/Kolkata}") String reportingZone) {
        this.jdbcTemplate = jdbcTemplate;
        this.reportingZone = ZoneId.of(reportingZone);
    }

    @GetMapping
    public DashboardResponse dashboard(@RequestParam(defaultValue = "DAY") String period) {
        String normalizedPeriod = period.trim().toUpperCase();
        ZonedDateTime now = ZonedDateTime.now(reportingZone);
        OffsetDateTime periodStart = switch (normalizedPeriod) {
            case "DAY" -> now.toLocalDate().atStartOfDay(reportingZone).toOffsetDateTime();
            case "WEEK" -> now.toLocalDate()
                    .with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY))
                    .atStartOfDay(reportingZone).toOffsetDateTime();
            case "MONTH" -> now.toLocalDate().withDayOfMonth(1)
                    .atStartOfDay(reportingZone).toOffsetDateTime();
            default -> throw new org.springframework.web.server.ResponseStatusException(
                    org.springframework.http.HttpStatus.BAD_REQUEST,
                    "Period must be DAY, WEEK or MONTH.");
        };

        Map<String, Long> statusCounts = new LinkedHashMap<>();
        STATUSES.forEach(status -> statusCounts.put(status, 0L));
        jdbcTemplate.query("""
                SELECT order_status, COUNT(*) AS order_count
                FROM customer_orders
                GROUP BY order_status
                """, (org.springframework.jdbc.core.RowCallbackHandler) rs ->
                statusCounts.put(rs.getString("order_status"), rs.getLong("order_count")));

        BigDecimal revenue = jdbcTemplate.queryForObject("""
                SELECT COALESCE(SUM(total_amount), 0)
                FROM customer_orders
                WHERE order_status = 'COMPLETED'
                  AND updated_at >= ?
                """, BigDecimal.class, periodStart);

        Long completedCount = jdbcTemplate.queryForObject("""
                SELECT COUNT(*)
                FROM customer_orders
                WHERE order_status = 'COMPLETED'
                  AND updated_at >= ?
                """, Long.class, periodStart);

        BigDecimal allTimeRevenue = jdbcTemplate.queryForObject("""
                SELECT COALESCE(SUM(total_amount), 0)
                FROM customer_orders
                WHERE order_status = 'COMPLETED'
                """, BigDecimal.class);

        List<AdminOrderSummary> activeOrders = queryOrders("""
                WHERE order_status IN ('PENDING_ACCEPTANCE', 'ACCEPTED', 'PREPARING', 'READY')
                ORDER BY created_at DESC
                """);

        List<AdminOrderSummary> completedOrders = queryOrders("""
                WHERE order_status = 'COMPLETED'
                  AND updated_at >= ?
                ORDER BY updated_at DESC
                """, periodStart);

        return new DashboardResponse(normalizedPeriod, revenue, allTimeRevenue, completedCount,
                statusCounts, activeOrders, completedOrders);
    }

    private List<AdminOrderSummary> queryOrders(String whereAndOrderBy, Object... args) {
        List<AdminOrderSummary> baseOrders = jdbcTemplate.query("""
                SELECT id, order_number, table_number, customer_name, customer_phone,
                       order_status, total_amount, created_at, updated_at
                FROM customer_orders
                """ + whereAndOrderBy,
                (rs, row) -> new AdminOrderSummary(
                        rs.getObject("id", UUID.class),
                        rs.getString("order_number"),
                        rs.getString("table_number"),
                        rs.getString("customer_name"),
                        rs.getString("customer_phone"),
                        rs.getString("order_status"),
                        rs.getBigDecimal("total_amount"),
                        rs.getObject("created_at", OffsetDateTime.class),
                        rs.getObject("updated_at", OffsetDateTime.class),
                        List.of()), args);

        List<AdminOrderSummary> orders = new ArrayList<>();
        for (AdminOrderSummary order : baseOrders) {
            List<AdminOrderItem> items = jdbcTemplate.query("""
                    SELECT item_name, unit_price, quantity, line_total
                    FROM order_items
                    WHERE order_id = ?
                    ORDER BY item_name
                    """, (rs, row) -> new AdminOrderItem(
                    rs.getString("item_name"),
                    rs.getBigDecimal("unit_price"),
                    rs.getInt("quantity"),
                    rs.getBigDecimal("line_total")), order.id());
            orders.add(new AdminOrderSummary(
                    order.id(), order.orderNumber(), order.tableNumber(), order.customerName(),
                    order.customerPhone(), order.status(), order.totalAmount(),
                    order.createdAt(), order.updatedAt(), items));
        }
        return orders;
    }

    public record DashboardResponse(
            String period,
            BigDecimal revenue,
            BigDecimal allTimeRevenue,
            Long completedOrderCount,
            Map<String, Long> statusCounts,
            List<AdminOrderSummary> activeOrders,
            List<AdminOrderSummary> completedOrders) {}

    public record AdminOrderSummary(
            UUID id,
            String orderNumber,
            String tableNumber,
            String customerName,
            String customerPhone,
            String status,
            BigDecimal totalAmount,
            OffsetDateTime createdAt,
            OffsetDateTime updatedAt,
            List<AdminOrderItem> items) {}

    public record AdminOrderItem(
            String itemName,
            BigDecimal unitPrice,
            int quantity,
            BigDecimal lineTotal) {}
}

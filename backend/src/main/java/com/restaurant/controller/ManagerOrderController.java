package com.restaurant.controller;

import org.springframework.dao.EmptyResultDataAccessException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/manager/orders")
@CrossOrigin(origins = "http://localhost:5174")
public class ManagerOrderController {

    private static final Map<String, List<String>> ALLOWED_TRANSITIONS = Map.of(
            "PENDING_ACCEPTANCE", List.of("ACCEPTED", "REJECTED"),
            "ACCEPTED", List.of("PREPARING"),
            "PREPARING", List.of("READY"),
            "READY", List.of("COMPLETED")
    );

    private final JdbcTemplate jdbcTemplate;

    public ManagerOrderController(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @GetMapping
    public List<OrderSummary> listOrders() {
        List<OrderSummary> orders = jdbcTemplate.query("""
                SELECT id, order_number, table_number, customer_name, customer_phone,
                       order_status, total_amount, created_at
                FROM customer_orders
                ORDER BY created_at DESC
                LIMIT 100
                """, (rs, row) -> new OrderSummary(
                rs.getObject("id", UUID.class),
                rs.getString("order_number"),
                rs.getString("table_number"),
                rs.getString("customer_name"),
                rs.getString("customer_phone"),
                rs.getString("order_status"),
                rs.getBigDecimal("total_amount"),
                rs.getObject("created_at", OffsetDateTime.class),
                List.of()));

        return orders.stream()
                .map(order -> new OrderSummary(
                        order.id(), order.orderNumber(), order.tableNumber(),
                        order.customerName(), order.customerPhone(), order.status(),
                        order.totalAmount(), order.createdAt(), itemsFor(order.id())))
                .toList();
    }

    @PatchMapping("/{orderId}/status")
    public UpdateOrderStatusResponse updateOrderStatus(
            @PathVariable UUID orderId,
            @RequestBody UpdateOrderStatusRequest request) {
        if (request == null || request.status() == null || request.status().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A target order status is required.");
        }

        String currentStatus;
        try {
            currentStatus = jdbcTemplate.queryForObject(
                    "SELECT order_status FROM customer_orders WHERE id = ?",
                    String.class, orderId);
        } catch (EmptyResultDataAccessException ex) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Order not found.");
        }

        String nextStatus = request.status().trim().toUpperCase();
        List<String> allowedNextStatuses = ALLOWED_TRANSITIONS.getOrDefault(currentStatus, List.of());
        if (!allowedNextStatuses.contains(nextStatus)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Order cannot move from " + currentStatus + " to " + nextStatus + ".");
        }

        int updated = jdbcTemplate.update("""
                UPDATE customer_orders
                SET order_status = ?, updated_at = CURRENT_TIMESTAMP
                WHERE id = ? AND order_status = ?
                """, nextStatus, orderId, currentStatus);

        if (updated != 1) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "The order was updated by another user. Refresh and try again.");
        }

        return new UpdateOrderStatusResponse(orderId, nextStatus);
    }

    private List<OrderItemSummary> itemsFor(UUID orderId) {
        return jdbcTemplate.query("""
                SELECT item_name, unit_price, quantity, line_total
                FROM order_items
                WHERE order_id = ?
                ORDER BY item_name
                """, (rs, row) -> new OrderItemSummary(
                rs.getString("item_name"),
                rs.getBigDecimal("unit_price"),
                rs.getInt("quantity"),
                rs.getBigDecimal("line_total")), orderId);
    }

    public record UpdateOrderStatusRequest(String status) {}

    public record UpdateOrderStatusResponse(UUID orderId, String status) {}

    public record OrderSummary(
            UUID id, String orderNumber, String tableNumber, String customerName,
            String customerPhone, String status, BigDecimal totalAmount,
            OffsetDateTime createdAt, List<OrderItemSummary> items) {}

    public record OrderItemSummary(
            String itemName, BigDecimal unitPrice, int quantity, BigDecimal lineTotal) {}
}

package com.restaurant.controller;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/manager/menu")
@CrossOrigin(origins = "http://localhost:5174")
public class ManagerMenuController {
    private final JdbcTemplate jdbcTemplate;

    public ManagerMenuController(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @PostMapping("/replace")
    @Transactional
    public MenuReplacementResponse replaceMenu(@Valid @RequestBody MenuReplacementRequest request) {
        if (request.categories() == null || request.categories().isEmpty()
                || request.items() == null || request.items().isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "The replacement menu must contain categories and menu items.");
        }

        List<String> categoryNames = request.categories().stream()
                .map(CategoryImport::name)
                .toList();
        if (categoryNames.stream().anyMatch(name -> name == null || name.isBlank())
                || categoryNames.stream().distinct().count() != categoryNames.size()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Category names must be non-empty and unique.");
        }
        if (request.items().stream().anyMatch(item -> item.name() == null || item.name().isBlank()
                || item.price() == null || item.price().compareTo(BigDecimal.ZERO) < 0
                || !categoryNames.contains(item.category()))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Every menu item must have a name, non-negative price and valid category.");
        }

        jdbcTemplate.update("DELETE FROM menu_items");
        jdbcTemplate.update("DELETE FROM menu_categories");

        java.util.Map<String, UUID> categoryIds = new java.util.LinkedHashMap<>();
        for (int index = 0; index < request.categories().size(); index++) {
            CategoryImport category = request.categories().get(index);
            UUID id = UUID.randomUUID();
            jdbcTemplate.update("""
                    INSERT INTO menu_categories (id, name, description, display_order, is_active)
                    VALUES (?, ?, NULL, ?, TRUE)
                    """, id, category.name().trim(), index + 1);
            categoryIds.put(category.name(), id);
        }

        for (MenuItemImport item : request.items()) {
            jdbcTemplate.update("""
                    INSERT INTO menu_items (id, category_id, name, description, price, is_available)
                    VALUES (?, ?, ?, NULL, ?, TRUE)
                    """, UUID.randomUUID(), categoryIds.get(item.category()),
                    item.name().trim(), item.price());
        }
        return new MenuReplacementResponse(categoryIds.size(), request.items().size());
    }

    @GetMapping("/categories")
    public List<CategoryResponse> categories() {
        return jdbcTemplate.query("""
                SELECT c.id, c.name, c.description, c.display_order, c.is_active,
                       COUNT(i.id) AS item_count
                FROM menu_categories c
                LEFT JOIN menu_items i ON i.category_id = c.id
                GROUP BY c.id
                ORDER BY c.display_order, c.name
                """, (rs, row) -> new CategoryResponse(
                rs.getObject("id", UUID.class), rs.getString("name"),
                rs.getString("description"), rs.getInt("display_order"),
                rs.getBoolean("is_active"), rs.getLong("item_count")));
    }

    @PostMapping("/categories")
    @ResponseStatus(HttpStatus.CREATED)
    public CategoryResponse createCategory(@Valid @RequestBody CategoryRequest request) {
        UUID id = UUID.randomUUID();
        jdbcTemplate.update("""
                INSERT INTO menu_categories (id, name, description, display_order)
                VALUES (?, ?, ?, ?)
                """, id, request.name().trim(), clean(request.description()), request.displayOrder());
        return categoryById(id);
    }

    @PutMapping("/categories/{categoryId}")
    public CategoryResponse updateCategory(@PathVariable UUID categoryId,
                                             @Valid @RequestBody CategoryRequest request) {
        int changed = jdbcTemplate.update("""
                UPDATE menu_categories SET name = ?, description = ?, display_order = ?
                WHERE id = ?
                """, request.name().trim(), clean(request.description()), request.displayOrder(), categoryId);
        if (changed == 0) throw notFound("Menu category not found.");
        return categoryById(categoryId);
    }

    @PatchMapping("/categories/{categoryId}/active")
    public CategoryResponse setCategoryActive(@PathVariable UUID categoryId,
                                                @RequestBody ActiveRequest request) {
        if (request == null || request.active() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Active must be true or false.");
        }
        int changed = jdbcTemplate.update(
                "UPDATE menu_categories SET is_active = ? WHERE id = ?", request.active(), categoryId);
        if (changed == 0) throw notFound("Menu category not found.");
        return categoryById(categoryId);
    }

    @GetMapping("/items")
    public List<MenuItemResponse> items() {
        return jdbcTemplate.query("""
                SELECT i.id, i.category_id, c.name AS category_name, i.name, i.description,
                       i.price, i.image_url, i.is_available
                FROM menu_items i JOIN menu_categories c ON c.id = i.category_id
                ORDER BY c.display_order, c.name, i.name
                """, (rs, row) -> mapItem(rs));
    }

    @PostMapping("/items")
    @ResponseStatus(HttpStatus.CREATED)
    public MenuItemResponse createItem(@Valid @RequestBody MenuItemRequest request) {
        requireActiveCategory(request.categoryId());
        UUID id = UUID.randomUUID();
        jdbcTemplate.update("""
                INSERT INTO menu_items (id, category_id, name, description, price, image_url)
                VALUES (?, ?, ?, ?, ?, ?)
                """, id, request.categoryId(), request.name().trim(),
                clean(request.description()), request.price(), clean(request.imageUrl()));
        return itemById(id);
    }

    @PutMapping("/items/{itemId}")
    public MenuItemResponse updateItem(@PathVariable UUID itemId,
                                       @Valid @RequestBody MenuItemRequest request) {
        requireActiveCategory(request.categoryId());
        int changed = jdbcTemplate.update("""
                UPDATE menu_items
                SET category_id = ?, name = ?, description = ?, price = ?, image_url = ?,
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = ?
                """, request.categoryId(), request.name().trim(), clean(request.description()),
                request.price(), clean(request.imageUrl()), itemId);
        if (changed == 0) throw notFound("Menu item not found.");
        return itemById(itemId);
    }

    @PatchMapping("/items/{itemId}/availability")
    public MenuItemResponse setItemAvailability(@PathVariable UUID itemId,
                                                 @RequestBody AvailabilityRequest request) {
        if (request == null || request.available() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Available must be true or false.");
        }
        int changed = jdbcTemplate.update("""
                UPDATE menu_items SET is_available = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
                """, request.available(), itemId);
        if (changed == 0) throw notFound("Menu item not found.");
        return itemById(itemId);
    }

    @DeleteMapping("/categories/{categoryId}")
    @Transactional
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteCategory(@PathVariable UUID categoryId) {
        Integer itemCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM menu_items WHERE category_id = ?", Integer.class, categoryId);
        if (itemCount == null || itemCount == 0) {
            int deleted = jdbcTemplate.update("DELETE FROM menu_categories WHERE id = ?", categoryId);
            if (deleted == 0) throw notFound("Menu category not found.");
            return;
        }
        throw new ResponseStatusException(HttpStatus.CONFLICT,
                "Move or delete the dishes in this category before deleting it.");
    }

    @DeleteMapping("/items/{itemId}")
    @Transactional
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteItem(@PathVariable UUID itemId) {
        int deleted = jdbcTemplate.update("DELETE FROM menu_items WHERE id = ?", itemId);
        if (deleted == 0) throw notFound("Menu item not found.");
    }

    private void requireActiveCategory(UUID categoryId) {
        Boolean active = jdbcTemplate.query(
                "SELECT is_active FROM menu_categories WHERE id = ?",
                rs -> rs.next() ? rs.getBoolean(1) : null, categoryId);
        if (active == null) throw notFound("Menu category not found.");
        if (!active) throw new ResponseStatusException(
                HttpStatus.CONFLICT, "Choose an active menu category.");
    }

    private CategoryResponse categoryById(UUID id) {
        return jdbcTemplate.queryForObject("""
                SELECT c.id, c.name, c.description, c.display_order, c.is_active,
                       (SELECT COUNT(*) FROM menu_items i WHERE i.category_id = c.id) AS item_count
                FROM menu_categories c WHERE c.id = ?
                """, (rs, row) -> new CategoryResponse(
                rs.getObject("id", UUID.class), rs.getString("name"),
                rs.getString("description"), rs.getInt("display_order"),
                rs.getBoolean("is_active"), rs.getLong("item_count")), id);
    }

    private MenuItemResponse itemById(UUID id) {
        return jdbcTemplate.queryForObject("""
                SELECT i.id, i.category_id, c.name AS category_name, i.name, i.description,
                       i.price, i.image_url, i.is_available
                FROM menu_items i JOIN menu_categories c ON c.id = i.category_id WHERE i.id = ?
                """, (rs, row) -> mapItem(rs), id);
    }

    private MenuItemResponse mapItem(java.sql.ResultSet rs) throws java.sql.SQLException {
        return new MenuItemResponse(
                rs.getObject("id", UUID.class), rs.getObject("category_id", UUID.class),
                rs.getString("category_name"), rs.getString("name"), rs.getString("description"),
                rs.getBigDecimal("price"), rs.getString("image_url"), rs.getBoolean("is_available"));
    }

    private String clean(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private ResponseStatusException notFound(String message) {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, message);
    }

    public record MenuReplacementRequest(@NotNull List<@Valid CategoryImport> categories,
                                          @NotNull List<@Valid MenuItemImport> items) {}
    public record CategoryImport(@NotBlank @Size(max = 100) String name) {}
    public record MenuItemImport(@NotBlank @Size(max = 150) String name,
                                 @NotBlank @Size(max = 100) String category,
                                 @NotNull @DecimalMin("0.00") @Digits(integer = 8, fraction = 2)
                                 BigDecimal price) {}
    public record MenuReplacementResponse(int categoriesCreated, int itemsCreated) {}
    public record CategoryRequest(@NotBlank @Size(max = 100) String name,
                                  @Size(max = 2000) String description, int displayOrder) {}
    public record MenuItemRequest(@NotBlank @Size(max = 150) String name,
                                  @Size(max = 2000) String description,
                                  @NotNull @DecimalMin("0.00") @Digits(integer = 8, fraction = 2)
                                  BigDecimal price,
                                  @NotNull UUID categoryId,
                                  @Size(max = 2000) String imageUrl) {}
    public record ActiveRequest(Boolean active) {}
    public record AvailabilityRequest(Boolean available) {}
    public record CategoryResponse(UUID id, String name, String description, int displayOrder,
                                   boolean active, long itemCount) {}
    public record MenuItemResponse(UUID id, UUID categoryId, String categoryName, String name,
                                   String description, BigDecimal price, String imageUrl,
                                   boolean available) {}
}

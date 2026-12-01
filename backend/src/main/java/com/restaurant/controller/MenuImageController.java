package com.restaurant.controller;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;
import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

@RestController
@RequestMapping("/api/manager/menu/items")
@CrossOrigin(origins = "http://localhost:5174")
public class MenuImageController {
    private static final long MAX_IMAGE_SIZE = 5L * 1024 * 1024;
    private static final Set<String> ALLOWED_TYPES = Set.of("image/jpeg", "image/png", "image/gif");
    private final JdbcTemplate jdbcTemplate;
    private final Path uploadDirectory;

    public MenuImageController(JdbcTemplate jdbcTemplate,
            @Value("${app.upload-dir:uploads}") String uploadDirectory) {
        this.jdbcTemplate = jdbcTemplate;
        this.uploadDirectory = Path.of(uploadDirectory).toAbsolutePath().normalize();
    }

    @PostMapping(value = "/{itemId}/image", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ImageUploadResponse> uploadImage(@PathVariable UUID itemId,
            @RequestPart("file") MultipartFile file) {
        if (file == null || file.isEmpty())
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose an image to upload.");
        if (file.getSize() > MAX_IMAGE_SIZE)
            throw new ResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE, "Image must be 5 MB or smaller.");

        String type = file.getContentType() == null ? "" : file.getContentType().toLowerCase(Locale.ROOT);
        if (!ALLOWED_TYPES.contains(type))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Only JPG, PNG and GIF images are supported.");

        String extension = switch (type) {
            case "image/jpeg" -> ".jpg";
            case "image/png" -> ".png";
            case "image/gif" -> ".gif";
            default -> throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unsupported image format.");
        };
        String format = extension.substring(1);
        Boolean exists = jdbcTemplate.query(
                "SELECT id FROM menu_items WHERE id = ?",
                (org.springframework.jdbc.core.ResultSetExtractor<Boolean>) rs -> rs.next(),
                itemId);
        if (!exists) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Menu item not found.");

        try {
            BufferedImage decoded = ImageIO.read(file.getInputStream());
            if (decoded == null || decoded.getWidth() > 6000 || decoded.getHeight() > 6000)
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "The selected file is not a supported image or its dimensions are too large.");

            Files.createDirectories(uploadDirectory);
            String filename = UUID.randomUUID() + extension;
            Path destination = uploadDirectory.resolve(filename).normalize();
            if (!destination.getParent().equals(uploadDirectory))
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid upload destination.");
            if (!ImageIO.write(decoded, format, destination.toFile()))
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Could not process the selected image.");

            String oldUrl = jdbcTemplate.query("SELECT image_url FROM menu_items WHERE id = ?",
                    rs -> rs.next() ? rs.getString(1) : null, itemId);
            jdbcTemplate.update("UPDATE menu_items SET image_url = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
                    "/uploads/" + filename, itemId);
            removePreviousLocalImage(oldUrl);
            return ResponseEntity.ok(new ImageUploadResponse("/uploads/" + filename));
        } catch (IOException ex) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Could not save the uploaded image.");
        }
    }

    private void removePreviousLocalImage(String imageUrl) {
        if (imageUrl == null || !imageUrl.startsWith("/uploads/")) return;
        String filename = imageUrl.substring("/uploads/".length());
        if (filename.contains("/") || filename.contains("\\") || filename.isBlank()) return;
        Path previous = uploadDirectory.resolve(filename).normalize();
        if (!previous.getParent().equals(uploadDirectory)) return;
        try { Files.deleteIfExists(previous); } catch (IOException ignored) { }
    }
    public record ImageUploadResponse(String imageUrl) {}
}

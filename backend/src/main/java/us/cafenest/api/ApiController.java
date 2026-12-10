package us.cafenest.api;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;
import java.util.Set;

@RestController
@RequestMapping("/api")
public class ApiController {

    private static final DateTimeFormatter LOCAL_TS = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss");
    private final WorkspaceStore store;
    private final CafeService cafe;
    private final RateLimiter limiter;

    public ApiController(WorkspaceStore store, CafeService cafe, @Value("${cafenest.guest-limit:30}") int guestLimit) {
        this.store = store;
        this.cafe = cafe;
        this.limiter = new RateLimiter(guestLimit);
    }

    private static String now() { return LocalDateTime.now().format(LOCAL_TS); }

    @GetMapping("/health")
    public Map<String, String> health() {
        return Map.of("status", "UP", "app", "CafeNest", "mode", "spring-boot");
    }

    // ---------- staff (X-API-Key) ----------

    @GetMapping("/workspace")
    public ResponseEntity<?> getWorkspace() {
        return store.load().<ResponseEntity<?>>map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.status(404).body(Map.of("error", "no café data yet")));
    }

    /** Saves a staff device's café, merged so guest orders it hasn't seen yet are never lost. */
    @PutMapping("/workspace")
    public synchronized ResponseEntity<?> putWorkspace(@RequestBody JsonNode ws) {
        if (!CafeService.valid(ws)) return ResponseEntity.badRequest().body(Map.of("error", "body must be CafeNest data with cafe, categories and items"));
        ObjectNode merged = cafe.merge(store.load().orElse(null), ws);
        store.save(merged);
        return ResponseEntity.ok(Map.of("ok", true, "savedAt", Instant.now().toString(), "orders", merged.path("orders").size()));
    }

    @GetMapping("/summary")
    public ResponseEntity<?> summary() {
        return store.load().<ResponseEntity<?>>map(ws -> ResponseEntity.ok(cafe.summary(ws, LocalDate.now().toString())))
                .orElseGet(() -> ResponseEntity.status(404).body(Map.of("error", "no café data yet")));
    }

    // ---------- guests (no key) ----------

    @GetMapping("/public/menu")
    public ResponseEntity<?> menu() {
        return store.load().<ResponseEntity<?>>map(ws -> ResponseEntity.ok(cafe.publicMenu(ws)))
                .orElseGet(() -> ResponseEntity.status(404).body(Map.of("error", "This café isn't set up yet.")));
    }

    @GetMapping("/public/orders/{id}")
    public ResponseEntity<?> order(@PathVariable String id) {
        var ws = store.load();
        JsonNode o = ws.map(w -> cafe.findOrder(w, id)).orElse(null);
        return o == null ? ResponseEntity.status(404).body(Map.of("error", "Order not found")) : ResponseEntity.ok(cafe.publicOrder(o));
    }

    @PostMapping("/public/orders")
    public synchronized ResponseEntity<?> placeOrder(@RequestBody JsonNode body, HttpServletRequest req) {
        if (!limiter.allow(req.getRemoteAddr())) return ResponseEntity.status(429).body(Map.of("error", "Too many requests. Please wait a minute."));
        var loaded = store.load();
        if (loaded.isEmpty()) return ResponseEntity.status(404).body(Map.of("error", "This café isn't set up yet."));
        ObjectNode ws = (ObjectNode) loaded.get();
        String table = body.path("table").asText("");
        if (!table.isEmpty() && cafe.openOrdersAt(ws, table) >= 20)
            return ResponseEntity.status(429).body(Map.of("errors", List.of("This table has a lot of open orders. Please ask a team member.")));
        CafeService.Priced p = cafe.priceOrder(ws, body);
        if (!p.ok()) return ResponseEntity.status(422).body(Map.of("errors", p.errors()));
        String source = "kiosk".equals(body.path("source").asText()) ? "kiosk" : "qr";
        ObjectNode o = cafe.placeOrder(ws, p.order(), now(), source);
        store.save(ws);
        return ResponseEntity.status(201).body(cafe.publicOrder(o));
    }

    @PostMapping("/public/calls")
    public synchronized ResponseEntity<?> call(@RequestBody JsonNode body, HttpServletRequest req) {
        if (!limiter.allow(req.getRemoteAddr())) return ResponseEntity.status(429).body(Map.of("error", "Too many requests. Please wait a minute."));
        var loaded = store.load();
        if (loaded.isEmpty()) return ResponseEntity.status(404).body(Map.of("error", "This café isn't set up yet."));
        ObjectNode ws = (ObjectNode) loaded.get();
        String table = body.path("table").asText(""), kind = body.path("kind").asText("");
        if (CafeService.byId(ws.path("tables"), table) == null || !Set.of("waiter", "bill").contains(kind))
            return ResponseEntity.badRequest().body(Map.of("error", "unknown table or request"));
        ObjectNode c = cafe.addCall(ws, table, kind, now());
        store.save(ws);
        return ResponseEntity.ok(Map.of("ok", true, "id", c.path("id").asText()));
    }

    @ExceptionHandler(org.springframework.http.converter.HttpMessageNotReadableException.class)
    public ResponseEntity<Map<String, String>> unreadable() {
        return ResponseEntity.badRequest().body(Map.of("error", "invalid JSON"));
    }
}

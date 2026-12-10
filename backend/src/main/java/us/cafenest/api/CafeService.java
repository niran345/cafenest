package us.cafenest.api;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.JsonNodeFactory;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.springframework.stereotype.Service;

import java.util.*;

/**
 * Same menu, pricing, stock, loyalty and merge rules as web/src/lib/cafe.js.
 * Prices always come from the menu stored on the server, never from the guest's phone.
 */
@Service
public class CafeService {

    static final int MAX_LINES = 40, MAX_QTY = 20, MAX_NOTE = 200, MAX_NAME = 60, LOW_STOCK = 5;
    private static final JsonNodeFactory F = JsonNodeFactory.instance;
    private final ObjectMapper mapper;

    public CafeService(ObjectMapper mapper) { this.mapper = mapper; }

    static double round2(double n) { return Math.round((n + Math.ulp(1.0)) * 100) / 100.0; }

    static String clean(JsonNode n, int max) {
        String s = n == null || n.isNull() || n.isMissingNode() ? "" : n.asText("");
        s = s.replaceAll("[\\u0000-\\u001f<>]", " ").trim();
        return s.length() > max ? s.substring(0, max) : s;
    }

    static JsonNode byId(JsonNode list, String id) {
        for (JsonNode x : list) if (id.equals(x.path("id").asText())) return x;
        return null;
    }

    static boolean tracked(JsonNode item) {
        JsonNode s = item.path("stock");
        return s.isNumber() || (s.isTextual() && !s.asText().isEmpty());
    }

    public static boolean valid(JsonNode ws) {
        return ws != null && ws.isObject() && ws.path("cafe").isObject() && ws.path("items").isArray() && ws.path("categories").isArray();
    }

    public record Priced(boolean ok, List<String> errors, ObjectNode order) {}

    /** Validate and price a guest/kiosk/counter order request. */
    public Priced priceOrder(JsonNode ws, JsonNode req) {
        Set<String> errors = new LinkedHashSet<>();
        JsonNode lines = req.path("lines");
        int n = lines.isArray() ? lines.size() : 0;
        if (n == 0) errors.add("Your order is empty.");
        if (n > MAX_LINES) errors.add("Orders can have up to " + MAX_LINES + " lines.");
        String type = req.path("type").asText("");
        String tableReq = req.path("table").isTextual() ? req.path("table").asText() : "";
        if (!List.of("dine_in", "takeaway", "pickup").contains(type)) type = tableReq.isEmpty() ? "pickup" : "dine_in";
        JsonNode table = null;
        if ("dine_in".equals(type)) {
            table = byId(ws.path("tables"), tableReq);
            if (table == null) errors.add("Unknown table. Please scan the QR code on your table again.");
        }
        Map<String, Integer> want = new LinkedHashMap<>();
        ArrayNode out = F.arrayNode();
        for (int i = 0; i < Math.min(n, MAX_LINES); i++) {
            JsonNode raw = lines.get(i);
            JsonNode item = byId(ws.path("items"), raw.path("itemId").asText(""));
            double q = raw.path("qty").asDouble(0);
            int qty = (int) Math.floor(q);
            if (item == null) { errors.add("An item in your order is no longer on the menu."); continue; }
            String name = item.path("name").asText();
            if (!item.path("available").asBoolean(false)) { errors.add(name + " is sold out."); continue; }
            if (qty < 1 || qty > MAX_QTY) { errors.add("Quantity for " + name + " must be 1–" + MAX_QTY + "."); continue; }
            List<String> opts = new ArrayList<>();
            if (raw.path("options").isArray()) raw.path("options").forEach(o -> opts.add(o.asText()));
            Object mods = resolveMods(ws, item, opts);
            if (mods instanceof String err) { errors.add(err); continue; }
            ArrayNode modArr = (ArrayNode) mods;
            double unit = item.path("price").asDouble(0);
            for (JsonNode m : modArr) unit += m.path("price").asDouble(0);
            want.merge(item.path("id").asText(), qty, Integer::sum);
            ObjectNode l = out.addObject();
            l.put("itemId", item.path("id").asText());
            l.put("name", name);
            l.put("icon", item.path("icon").asText(""));
            l.put("qty", qty);
            l.put("unit", round2(unit));
            l.set("mods", modArr);
            l.put("note", clean(raw.path("note"), MAX_NOTE));
            l.put("catId", item.path("catId").asText(""));
        }
        for (var e : want.entrySet()) {
            JsonNode it = byId(ws.path("items"), e.getKey());
            if (tracked(it) && e.getValue() > it.path("stock").asDouble()) errors.add("Only " + it.path("stock").asInt() + " × " + it.path("name").asText() + " left.");
        }
        if (!errors.isEmpty()) return new Priced(false, new ArrayList<>(errors), null);
        ObjectNode o = F.objectNode();
        o.put("type", type);
        if (table != null) o.put("table", table.path("id").asText()); else o.putNull("table");
        o.set("lines", out);
        double tipAmount = req.has("tipAmount") && !req.path("tipAmount").isNull() ? Math.max(0, req.path("tipAmount").asDouble(0)) : -1;
        totals(ws.path("cafe"), out, tipAmount >= 0 ? null : req.path("tipPct").asDouble(0), tipAmount >= 0 ? tipAmount : null, o);
        ObjectNode c = o.putObject("customer");
        c.put("name", clean(req.path("customer").path("name"), MAX_NAME));
        c.put("phone", clean(req.path("customer").path("phone"), 30));
        o.put("note", clean(req.path("note"), MAX_NOTE));
        return new Priced(true, List.of(), o);
    }

    /** Returns the chosen modifiers as an ArrayNode, or an error message String. */
    Object resolveMods(JsonNode ws, JsonNode item, List<String> optionIds) {
        Set<String> chosen = new LinkedHashSet<>(optionIds);
        ArrayNode mods = F.arrayNode();
        String name = item.path("name").asText();
        for (JsonNode gid : item.path("modGroups")) {
            JsonNode g = byId(ws.path("modGroups"), gid.asText());
            if (g == null) continue;
            List<JsonNode> picked = new ArrayList<>();
            for (JsonNode o : g.path("options")) if (chosen.contains(o.path("id").asText())) picked.add(o);
            picked.forEach(o -> chosen.remove(o.path("id").asText()));
            String gname = g.path("name").asText().toLowerCase(Locale.ROOT);
            if (!g.path("multi").asBoolean(false) && picked.size() > 1) return "Choose one " + gname + " for " + name + ".";
            if (g.path("required").asBoolean(false) && picked.isEmpty()) return "Choose a " + gname + " for " + name + ".";
            for (JsonNode o : picked) {
                ObjectNode m = mods.addObject();
                m.put("group", g.path("name").asText());
                m.put("optionId", o.path("id").asText());
                m.put("name", o.path("name").asText());
                m.put("price", round2(o.path("price").asDouble(0)));
            }
        }
        if (!chosen.isEmpty()) return "Unknown option for " + name + ".";
        return mods;
    }

    static void totals(JsonNode cafe, JsonNode lines, Double tipPct, Double tipAmount, ObjectNode into) {
        double sub = 0;
        for (JsonNode l : lines) sub += l.path("unit").asDouble() * l.path("qty").asInt();
        sub = round2(sub);
        double service = round2(sub * cafe.path("serviceCharge").asDouble(0) / 100);
        double tax = round2((sub + service) * cafe.path("taxRate").asDouble(0) / 100);
        double tip = tipAmount != null ? round2(tipAmount) : round2(sub * Math.max(0, tipPct == null ? 0 : tipPct) / 100);
        into.put("subtotal", sub);
        into.put("service", service);
        into.put("tax", tax);
        into.put("tip", tip);
        into.put("total", round2(sub + service + tax + tip));
    }

    /** Store a priced order, take stock and record the loyalty visit. */
    public ObjectNode placeOrder(ObjectNode ws, ObjectNode priced, String at, String source) {
        ArrayNode orders = arr(ws, "orders");
        int max = 100;
        for (JsonNode o : orders) max = Math.max(max, o.path("no").asInt(0));
        ObjectNode o = F.objectNode();
        o.put("id", "o" + UUID.randomUUID().toString().replace("-", "").substring(0, 14));
        o.put("no", max + 1);
        o.put("at", at);
        o.put("source", source);
        o.put("status", "new");
        o.putObject("statusAt").put("new", at);
        o.put("updatedAt", at);
        o.put("paid", false);
        o.put("payMethod", "");
        o.put("paidAt", "");
        o.setAll(priced);
        orders.insert(0, o);
        for (JsonNode l : o.path("lines")) {
            JsonNode it = byId(ws.path("items"), l.path("itemId").asText());
            if (it instanceof ObjectNode item && tracked(item)) {
                int left = Math.max(0, item.path("stock").asInt() - l.path("qty").asInt());
                item.put("stock", left);
                if (left == 0) item.put("available", false);
            }
        }
        String phone = o.path("customer").path("phone").asText("");
        if (!norm(phone).isEmpty()) touchCustomer(ws, o.path("customer").path("name").asText(""), phone, at);
        return o;
    }

    static String norm(String phone) {
        String d = phone == null ? "" : phone.replaceAll("\\D", "");
        return d.length() > 10 ? d.substring(d.length() - 10) : d;
    }

    void touchCustomer(ObjectNode ws, String name, String phone, String at) {
        ArrayNode list = arr(ws, "customers");
        ObjectNode c = null;
        for (JsonNode x : list) if (norm(x.path("phone").asText()).equals(norm(phone))) c = (ObjectNode) x;
        if (c == null) {
            c = list.addObject();
            c.put("id", "c" + UUID.randomUUID().toString().substring(0, 8));
            c.put("name", name.isEmpty() ? "Guest" : name);
            c.put("phone", phone);
            c.put("stamps", 0);
            c.put("rewards", 0);
            c.put("visits", 0);
            c.put("spent", 0);
            c.put("joined", at.substring(0, 10));
        }
        if (!name.isEmpty() && (c.path("name").asText().isEmpty() || "Guest".equals(c.path("name").asText()))) c.put("name", name);
        c.put("visits", c.path("visits").asInt(0) + 1);
        c.put("lastVisit", at.substring(0, 10));
        c.put("updatedAt", at);
    }

    public ObjectNode addCall(ObjectNode ws, String table, String kind, String at) {
        ArrayNode calls = arr(ws, "calls");
        for (JsonNode c : calls) if (table.equals(c.path("table").asText()) && kind.equals(c.path("kind").asText()) && !c.path("done").asBoolean()) return (ObjectNode) c;
        ObjectNode c = F.objectNode();
        c.put("id", "k" + UUID.randomUUID().toString().substring(0, 12));
        c.put("table", table);
        c.put("kind", kind);
        c.put("at", at);
        c.put("done", false);
        c.put("updatedAt", at);
        calls.insert(0, c);
        while (calls.size() > 300) calls.remove(calls.size() - 1);
        return c;
    }

    /** The menu guests may see: no costs or stock counts. */
    public ObjectNode publicMenu(JsonNode ws) {
        ObjectNode m = F.objectNode();
        JsonNode c = ws.path("cafe");
        ObjectNode cafe = m.putObject("cafe");
        for (String k : List.of("name", "tagline", "currency", "locale", "taxRate", "serviceCharge", "tips", "hours", "phone", "address", "wifi")) if (c.has(k)) cafe.set(k, c.get(k));
        cafe.put("loyaltyGoal", Math.max(2, c.path("loyaltyGoal").asInt(9)));
        m.set("categories", ws.path("categories"));
        ArrayNode items = m.putArray("items");
        for (JsonNode it : ws.path("items")) {
            ObjectNode x = it.deepCopy();
            x.remove("cost");
            x.remove("stock");
            if (tracked(it) && it.path("stock").asDouble() <= LOW_STOCK) x.put("left", it.path("stock").asInt()); else x.putNull("left");
            items.add(x);
        }
        m.set("modGroups", ws.path("modGroups").isArray() ? ws.path("modGroups") : F.arrayNode());
        ArrayNode tables = m.putArray("tables");
        for (JsonNode t : ws.path("tables")) tables.addObject().put("id", t.path("id").asText()).put("name", t.path("name").asText());
        return m;
    }

    /** What a guest can see about their own order (no customer details or payment method). */
    public ObjectNode publicOrder(JsonNode o) {
        ObjectNode p = F.objectNode();
        for (String k : List.of("id", "no", "status", "statusAt", "table", "type", "subtotal", "service", "tax", "tip", "total", "paid", "at")) if (o.has(k)) p.set(k, o.get(k));
        ArrayNode lines = p.putArray("lines");
        for (JsonNode l : o.path("lines")) {
            ObjectNode x = lines.addObject();
            for (String k : List.of("name", "qty", "unit", "mods", "icon")) if (l.has(k)) x.set(k, l.get(k));
        }
        return p;
    }

    public JsonNode findOrder(JsonNode ws, String id) { return byId(ws.path("orders"), id); }

    public long openOrdersAt(JsonNode ws, String table) {
        long n = 0;
        for (JsonNode o : ws.path("orders")) {
            String st = o.path("status").asText();
            if (table.equals(o.path("table").asText()) && !"served".equals(st) && !"cancelled".equals(st)) n++;
        }
        return n;
    }

    /** Orders, calls and customers merge by id (newest updatedAt wins); everything else comes from incoming. */
    public ObjectNode merge(JsonNode base, JsonNode incoming) {
        ObjectNode out = incoming.deepCopy();
        if (base == null) return out;
        for (String k : List.of("orders", "calls", "customers")) {
            Map<String, JsonNode> map = new LinkedHashMap<>();
            for (JsonNode x : base.path(k)) map.put(x.path("id").asText(), x);
            for (JsonNode x : incoming.path(k)) {
                JsonNode old = map.get(x.path("id").asText());
                if (old == null || stamp(x).compareTo(stamp(old)) >= 0) map.put(x.path("id").asText(), x);
            }
            List<JsonNode> list = new ArrayList<>(map.values());
            if (!"customers".equals(k)) list.sort((a, b) -> b.path("at").asText("").compareTo(a.path("at").asText("")));
            ArrayNode arr = out.putArray(k);
            list.forEach(arr::add);
        }
        return out;
    }

    private static String stamp(JsonNode x) { return x.path("updatedAt").asText(x.path("at").asText("")); }

    public Map<String, Object> summary(JsonNode ws, String day) {
        int orders = 0, items = 0, open = 0, calls = 0;
        double sales = 0, tips = 0;
        for (JsonNode o : ws.path("orders")) {
            String st = o.path("status").asText();
            if (!"served".equals(st) && !"cancelled".equals(st)) open++;
            if ("cancelled".equals(st) || !o.path("at").asText("").startsWith(day)) continue;
            orders++;
            sales += o.path("subtotal").asDouble();
            tips += o.path("tip").asDouble();
            for (JsonNode l : o.path("lines")) items += l.path("qty").asInt();
        }
        for (JsonNode c : ws.path("calls")) if (!c.path("done").asBoolean()) calls++;
        Map<String, Object> s = new LinkedHashMap<>();
        s.put("cafe", ws.path("cafe").path("name").asText(""));
        s.put("day", day);
        s.put("orders", orders);
        s.put("sales", round2(sales));
        s.put("tips", round2(tips));
        s.put("avg", orders == 0 ? 0 : round2(sales / orders));
        s.put("items", items);
        s.put("openOrders", open);
        s.put("calls", calls);
        return s;
    }

    static ArrayNode arr(ObjectNode ws, String k) {
        return ws.path(k).isArray() ? (ArrayNode) ws.get(k) : ws.putArray(k);
    }

    ObjectMapper mapper() { return mapper; }
}

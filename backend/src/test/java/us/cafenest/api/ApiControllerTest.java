package us.cafenest.api;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.web.servlet.MockMvc;

import java.nio.charset.StandardCharsets;

import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {"cafenest.data-dir=${java.io.tmpdir}/cafenest-test-${random.uuid}", "cafenest.guest-limit=1000"})
@AutoConfigureMockMvc
@DirtiesContext
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class ApiControllerTest {

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper mapper;

    String demo() throws Exception {
        return new String(getClass().getResourceAsStream("/demo.json").readAllBytes(), StandardCharsets.UTF_8);
    }

    @Test @Order(1)
    void emptyServer() throws Exception {
        mvc.perform(get("/api/health")).andExpect(status().isOk()).andExpect(jsonPath("$.app").value("CafeNest"));
        mvc.perform(get("/api/workspace")).andExpect(status().isNotFound());
        mvc.perform(get("/api/public/menu")).andExpect(status().isNotFound());
        mvc.perform(put("/api/workspace").contentType(MediaType.APPLICATION_JSON).content("{\"nope\":1}")).andExpect(status().isBadRequest());
        mvc.perform(put("/api/workspace").contentType(MediaType.APPLICATION_JSON).content("not json")).andExpect(status().isBadRequest());
    }

    @Test @Order(2)
    void guestFlow() throws Exception {
        mvc.perform(put("/api/workspace").contentType(MediaType.APPLICATION_JSON).content(demo())).andExpect(status().isOk());

        mvc.perform(get("/api/public/menu"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.cafe.name", startsWith("Brew & Bloom Caf")))
                .andExpect(jsonPath("$.items[0].cost").doesNotExist())
                .andExpect(jsonPath("$.items[?(@.id=='bagel')].left").value(contains(3)));

        mvc.perform(post("/api/public/orders").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"table\":\"T5\",\"lines\":[{\"itemId\":\"brownie\",\"qty\":1}]}"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.errors[0]", containsString("sold out")));
        mvc.perform(post("/api/public/orders").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"table\":\"T5\",\"lines\":[{\"itemId\":\"latte\",\"qty\":1,\"options\":[]}]}"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.errors[0]", containsString("size")));

        String body = mvc.perform(post("/api/public/orders").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"table\":\"T5\",\"lines\":[{\"itemId\":\"latte\",\"qty\":2,\"options\":[\"size-l\",\"milk-oat\"],\"unit\":0.01}],\"tipPct\":20,\"customer\":{\"name\":\"Ana\",\"phone\":\"917 555 0199\"}}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.subtotal").value(13.6))
                .andExpect(jsonPath("$.tax").value(1.21))
                .andExpect(jsonPath("$.tip").value(2.72))
                .andExpect(jsonPath("$.total").value(17.53))
                .andExpect(jsonPath("$.status").value("new"))
                .andExpect(jsonPath("$.customer").doesNotExist())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        String id = mapper.readTree(body).path("id").asText();

        mvc.perform(get("/api/public/orders/" + id)).andExpect(status().isOk()).andExpect(jsonPath("$.lines[0].qty").value(2));
        mvc.perform(get("/api/public/orders/nope")).andExpect(status().isNotFound());

        mvc.perform(post("/api/public/calls").contentType(MediaType.APPLICATION_JSON).content("{\"table\":\"T5\",\"kind\":\"bill\"}")).andExpect(status().isOk());
        mvc.perform(post("/api/public/calls").contentType(MediaType.APPLICATION_JSON).content("{\"table\":\"ZZ\",\"kind\":\"bill\"}")).andExpect(status().isBadRequest());

        // Stock: 3 bagels, ordering 3 sells it out.
        mvc.perform(post("/api/public/orders").contentType(MediaType.APPLICATION_JSON)
                .content("{\"type\":\"pickup\",\"lines\":[{\"itemId\":\"bagel\",\"qty\":3,\"options\":[\"warm-yes\"]}],\"customer\":{\"name\":\"Jo\"}}")).andExpect(status().isCreated());

        // A stale staff save must not remove the guest orders.
        mvc.perform(put("/api/workspace").contentType(MediaType.APPLICATION_JSON).content(demo())).andExpect(status().isOk());
        JsonNode ws = mapper.readTree(mvc.perform(get("/api/workspace")).andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8));
        boolean found = false;
        for (JsonNode o : ws.path("orders")) if (id.equals(o.path("id").asText())) found = true;
        assertTrue(found, "guest order survives a stale staff save");
        assertTrue(ws.path("customers").toString().contains("Ana"));

        mvc.perform(get("/api/summary")).andExpect(status().isOk()).andExpect(jsonPath("$.openOrders", greaterThanOrEqualTo(2))).andExpect(jsonPath("$.calls", greaterThanOrEqualTo(1)));
    }
}

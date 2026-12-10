package us.cafenest.api;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {"cafenest.api-key=s3cret", "cafenest.guest-limit=2", "cafenest.data-dir=${java.io.tmpdir}/cafenest-key-${random.uuid}"})
@AutoConfigureMockMvc
@DirtiesContext
class ApiKeyTest {

    @Autowired MockMvc mvc;

    @Test
    void staffRoutesNeedKeyGuestRoutesDoNot() throws Exception {
        mvc.perform(get("/api/health")).andExpect(status().isOk());
        mvc.perform(get("/api/workspace")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/workspace").header("X-API-Key", "wrong")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/workspace").header("X-API-Key", "s3cret")).andExpect(status().isNotFound());
        mvc.perform(options("/api/workspace")).andExpect(status().isOk());
        mvc.perform(get("/api/public/menu")).andExpect(status().isNotFound()); // open, but no café yet
    }

    @Test
    void guestWritesAreRateLimited() throws Exception {
        String body = "{\"table\":\"T1\",\"kind\":\"waiter\"}";
        mvc.perform(post("/api/public/calls").contentType("application/json").content(body).with(r -> { r.setRemoteAddr("10.9.9.9"); return r; })).andExpect(status().isNotFound());
        mvc.perform(post("/api/public/calls").contentType("application/json").content(body).with(r -> { r.setRemoteAddr("10.9.9.9"); return r; })).andExpect(status().isNotFound());
        mvc.perform(post("/api/public/calls").contentType("application/json").content(body).with(r -> { r.setRemoteAddr("10.9.9.9"); return r; })).andExpect(status().isTooManyRequests());
    }
}

package us.cafenest.api;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.Optional;

/** Keeps the café data as a JSON file. Swap for a database (e.g. RDS PostgreSQL) if needed. */
@Component
public class WorkspaceStore {

    private final ObjectMapper mapper;
    private final Path file;

    public WorkspaceStore(ObjectMapper mapper, @Value("${cafenest.data-dir:./data}") String dataDir) {
        this.mapper = mapper;
        this.file = Path.of(dataDir).resolve("workspace.json");
    }

    public synchronized Optional<JsonNode> load() {
        if (!Files.exists(file)) return Optional.empty();
        try {
            return Optional.of(mapper.readTree(file.toFile()));
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    public synchronized void save(JsonNode workspace) {
        try {
            Files.createDirectories(file.getParent());
            Path tmp = file.resolveSibling("workspace.json.tmp");
            mapper.writeValue(tmp.toFile(), workspace);
            Files.move(tmp, file, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }
}

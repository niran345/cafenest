package us.cafenest.api;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/** CafeNest café server. Stores the café data as one JSON document on disk. */
@SpringBootApplication
public class CafeNestApplication {
    public static void main(String[] args) {
        SpringApplication.run(CafeNestApplication.class, args);
    }
}

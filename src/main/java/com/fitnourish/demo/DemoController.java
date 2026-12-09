package com.fitnourish.demo;

import com.fitnourish.auth.AuthService;
import com.fitnourish.common.Access;
import com.fitnourish.common.Roles;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
public class DemoController {
    private final AuthService auth;
    private final DemoDataSeeder seeder;

    public DemoController(AuthService auth, DemoDataSeeder seeder) {
        this.auth = auth;
        this.seeder = seeder;
    }

    @PostMapping("/api/admin/demo/reset")
    public Map<String, Object> reset(@RequestHeader(value = "Authorization", required = false) String header) {
        Access.requireRole(auth.require(header), Roles.ADMIN);
        seeder.reset();
        return seeder.counts();
    }
}

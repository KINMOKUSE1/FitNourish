package com.fitnourish.admin;

import com.fitnourish.auth.Account;
import com.fitnourish.auth.AuthService;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
public class AdminController {
    private final AuthService auth;
    private final AdminService admin;

    public AdminController(AuthService auth, AdminService admin) {
        this.auth = auth;
        this.admin = admin;
    }

    @PostMapping("/api/admin/accounts")
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> createAccount(@RequestHeader(value = "Authorization", required = false) String header,
                                             @RequestBody Map<String, Object> body) {
        Account me = auth.require(header);
        return admin.createAccount(me, str(body.get("username")), str(body.get("password")),
                str(body.get("role")), str(body.get("displayName")));
    }

    @GetMapping("/api/admin/accounts")
    public Map<String, Object> accounts(@RequestHeader(value = "Authorization", required = false) String header) {
        return admin.listAccounts(auth.require(header));
    }

    @PatchMapping("/api/admin/accounts/{id}/role")
    public Map<String, Object> role(@RequestHeader(value = "Authorization", required = false) String header,
                                    @PathVariable String id, @RequestBody Map<String, Object> body) {
        return admin.changeRole(auth.require(header), id, str(body.get("role")));
    }

    @PatchMapping("/api/admin/accounts/{id}/status")
    public Map<String, Object> status(@RequestHeader(value = "Authorization", required = false) String header,
                                      @PathVariable String id, @RequestBody Map<String, Object> body) {
        return admin.setStatus(auth.require(header), id, bool(body.get("enabled")));
    }

    @PostMapping("/api/admin/catalog/exercises")
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> addExercise(@RequestHeader(value = "Authorization", required = false) String header,
                                           @RequestBody Map<String, Object> body) {
        return admin.addExercise(auth.require(header), str(body.get("name")));
    }

    @PatchMapping("/api/admin/catalog/exercises/{id}/status")
    public Map<String, Object> exerciseStatus(@RequestHeader(value = "Authorization", required = false) String header,
                                              @PathVariable String id, @RequestBody Map<String, Object> body) {
        return admin.setExerciseStatus(auth.require(header), id, bool(body.get("enabled")));
    }

    @GetMapping("/api/catalog/exercises")
    public Map<String, Object> catalog(@RequestHeader(value = "Authorization", required = false) String header) {
        List<Map<String, Object>> list = admin.catalog(auth.require(header));
        return Map.of("exercises", list);
    }

    private static String str(Object value) { return value == null ? null : String.valueOf(value); }
    private static Boolean bool(Object value) {
        if (value instanceof Boolean b) return b;
        if (value instanceof String s) return Boolean.parseBoolean(s);
        return null;
    }
}

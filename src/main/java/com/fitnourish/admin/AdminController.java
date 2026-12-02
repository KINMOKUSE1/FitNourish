package com.fitnourish.admin;

import com.fitnourish.auth.SessionStore;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * T02 演示级管理控制器：仅实现 AC-09-01 / AC-09-04 需要的最小端点。
 * 权限判定在服务端（SessionStore 角色），非管理员一律 403。
 */
@RestController
public class AdminController {

    private final AdminStore store;
    private final SessionStore sessions;

    public AdminController(AdminStore store, SessionStore sessions) {
        this.store = store;
        this.sessions = sessions;
    }

    /** AC-09-01: 管理员创建账号并指定角色 */
    @PostMapping("/api/admin/accounts")
    public ResponseEntity<Map<String, Object>> createAccount(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String token,
            @RequestBody Map<String, String> body) {
        if (!isAdmin(token)) {
            return ResponseEntity.status(403).body(Map.of("error", "权限不足"));
        }
        String username = body.get("username");
        String role = body.get("role");
        if (!store.saveAccount(username, role)) {
            return ResponseEntity.status(400).body(Map.of("error", "账号无效或已存在"));
        }
        return ResponseEntity.ok().body(Map.of("username", username, "role", role, "enabled", true));
    }

    /** 供测试与 AC-09-01 断言用：读取账号角色（管理员可见） */
    @GetMapping("/api/admin/accounts/{username}")
    public ResponseEntity<Map<String, Object>> getAccount(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String token,
            @PathVariable String username) {
        if (!isAdmin(token)) {
            return ResponseEntity.status(403).body(Map.of("error", "权限不足"));
        }
        AdminStore.Account acc = store.findAccount(username);
        if (acc == null) {
            return ResponseEntity.status(404).body(Map.of("error", "账号不存在"));
        }
        return ResponseEntity.ok().body(Map.of("username", acc.username, "role", acc.role, "enabled", acc.enabled));
    }

    /** AC-09-04: 管理员新增公共动作，保存为启用 */
    @PostMapping("/api/admin/catalog/exercises")
    public ResponseEntity<Map<String, Object>> addExercise(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String token,
            @RequestBody Map<String, String> body) {
        if (!isAdmin(token)) {
            return ResponseEntity.status(403).body(Map.of("error", "权限不足"));
        }
        String name = body.get("name");
        String error = store.addExercise(name);
        if (error != null) {
            return ResponseEntity.status(400).body(Map.of("error", error));
        }
        return ResponseEntity.ok().body(Map.of("name", name, "enabled", true));
    }

    /** AC-09-04: 公共动作列表（教练编排时可见启用的动作） */
    @GetMapping("/api/catalog/exercises")
    public ResponseEntity<Map<String, Object>> listExercises() {
        List<String> names = store.allExercises().values().stream()
                .filter(e -> e.enabled)
                .map(e -> e.name)
                .toList();
        return ResponseEntity.ok().body(Map.of("exercises", names));
    }

    private boolean isAdmin(String token) {
        if (token == null) {
            return false;
        }
        String t = token.startsWith("Bearer ") ? token.substring(7) : token;
        return "管理员".equals(sessions.roleOf(t));
    }
}

package com.fitnourish.profile;

import com.fitnourish.auth.SessionStore;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/**
 * T03 演示级档案控制器：AC-02-01（学员维护四项字段并可读回）/ AC-02-04（无关系教练拒绝）。
 * 权限在服务端按 SessionStore 角色与样例关系判定。
 */
@RestController
public class ProfileController {

    private final ProfileStore store;
    private final SessionStore sessions;

    public ProfileController(ProfileStore store, SessionStore sessions) {
        this.store = store;
        this.sessions = sessions;
    }

    /** AC-02-01: 学员保存自己四项档案字段 */
    @PutMapping("/api/profiles/me")
    public ResponseEntity<Map<String, Object>> saveMyProfile(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String token,
            @RequestBody Map<String, Object> body) {
        String role = roleOf(token);
        if (!"学员".equals(role)) {
            return ResponseEntity.status(403).body(Map.of("error", "权限不足"));
        }
        String username = usernameOf(token);
        try {
            ProfileStore.Profile p = new ProfileStore.Profile(
                    (String) body.get("goal"),
                    (String) body.get("experience"),
                    ((Number) body.get("sessionsPerWeek")).intValue(),
                    (String) body.get("equipment"));
            store.save(username, p);
            return ResponseEntity.ok().body(Map.of("saved", true));
        } catch (RuntimeException e) {
            return ResponseEntity.status(422).body(Map.of("error", "字段无效"));
        }
    }

    /** AC-02-01: 本人再次查看显示相同值 */
    @GetMapping("/api/profiles/me")
    public ResponseEntity<Map<String, Object>> myProfile(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String token) {
        String role = roleOf(token);
        if (!"学员".equals(role)) {
            return ResponseEntity.status(403).body(Map.of("error", "权限不足"));
        }
        ProfileStore.Profile p = store.find(usernameOf(token));
        if (p == null) {
            return ResponseEntity.status(404).body(Map.of("error", "档案不存在"));
        }
        return ResponseEntity.ok().body(toMap(p));
    }

    /** AC-02-01/04: 教练查看学员档案，须为负责教练 */
    @GetMapping("/api/profiles/students/{student}")
    public ResponseEntity<Map<String, Object>> studentProfile(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String token,
            @PathVariable String student) {
        String role = roleOf(token);
        if (!"教练".equals(role)) {
            return ResponseEntity.status(403).body(Map.of("error", "权限不足"));
        }
        if (!store.isResponsibleCoach(usernameOf(token), student)) {
            return ResponseEntity.status(403).body(Map.of("error", "权限不足"));
        }
        ProfileStore.Profile p = store.find(student);
        if (p == null) {
            return ResponseEntity.status(404).body(Map.of("error", "档案不存在"));
        }
        return ResponseEntity.ok().body(toMap(p));
    }

    private Map<String, Object> toMap(ProfileStore.Profile p) {
        return Map.of("goal", p.goal, "experience", p.experience,
                "sessionsPerWeek", p.sessionsPerWeek, "equipment", p.equipment);
    }

    private String tokenOf(String token) {
        return token == null ? null : (token.startsWith("Bearer ") ? token.substring(7) : token);
    }
    private String roleOf(String token) {
        return sessions.roleOf(tokenOf(token));
    }
    private String usernameOf(String token) {
        String t = tokenOf(token);
        // SessionStore 不暴露 username，演示中从 create 时传入；这里按 token 映射回 username。
        return sessions.usernameOf(t);
    }
}

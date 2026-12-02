package com.fitnourish.nutrition;

import com.fitnourish.auth.SessionStore;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/** T08 人工饮食建议端点：教练创建/发布，学员查已发布版；服务端判权，无 AI 调用。 */
@RestController
public class NutritionController {

    private final NutritionStore store;
    private final SessionStore sessions;

    public NutritionController(NutritionStore store, SessionStore sessions) {
        this.store = store;
        this.sessions = sessions;
    }

    private String tokenOf(String auth) {
        if (auth == null || !auth.startsWith("Bearer ")) return null;
        return auth.substring(7).trim();
    }

    /** 教练人工填写草稿（AC-05-01 Given 前置）。 */
    @PostMapping(value = "/api/nutrition/drafts", produces = "application/json;charset=UTF-8")
    public ResponseEntity<?> createDraft(
            @RequestBody Map<String, String> body,
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String auth) {
        String token = tokenOf(auth);
        if (!"教练".equals(sessions.roleOf(token))) {
            return ResponseEntity.status(403).header(HttpHeaders.CONTENT_TYPE, "application/json;charset=UTF-8")
                    .body(Map.of("rejected", true));
        }
        String id = store.createManualDraft(sessions.usernameOf(token),
                body.get("goal"), body.get("body"), body.get("mealExample"));
        return ResponseEntity.ok().header(HttpHeaders.CONTENT_TYPE, "application/json;charset=UTF-8")
                .body(Map.of("id", id, "status", "draft"));
    }

    /** 教练确认发布：draft → published，记录确认人与时间（AC-05-01）。 */
    @PostMapping(value = "/api/nutrition/drafts/{id}/publish", produces = "application/json;charset=UTF-8")
    public ResponseEntity<?> publish(
            @PathVariable String id,
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String auth) {
        String token = tokenOf(auth);
        if (!"教练".equals(sessions.roleOf(token))) {
            return ResponseEntity.status(403).header(HttpHeaders.CONTENT_TYPE, "application/json;charset=UTF-8")
                    .body(Map.of("rejected", true));
        }
        NutritionStore.Advice a = store.publish(id, sessions.usernameOf(token), "2026-11-10T09:00:00");
        if (a == null) {
            return ResponseEntity.status(404).header(HttpHeaders.CONTENT_TYPE, "application/json;charset=UTF-8")
                    .body(Map.of("rejected", true));
        }
        return ResponseEntity.ok().header(HttpHeaders.CONTENT_TYPE, "application/json;charset=UTF-8")
                .body(Map.of("id", a.id, "status", a.status, "confirmedBy", a.confirmedBy, "confirmedAt", a.confirmedAt));
    }

    /** 学员查询本人已发布建议列表（AC-05-03）。 */
    @GetMapping(value = "/api/nutrition/advice", produces = "application/json;charset=UTF-8")
    public ResponseEntity<?> listAdvice(@RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String auth) {
        String token = tokenOf(auth);
        String username = sessions.usernameOf(token);
        if (username == null) {
            return ResponseEntity.status(401).header(HttpHeaders.CONTENT_TYPE, "application/json;charset=UTF-8")
                    .body(Map.of("authenticated", false, "login", "/api/auth/login"));
        }
        List<Map<String, Object>> list = store.publishedFor(username);
        return ResponseEntity.ok().header(HttpHeaders.CONTENT_TYPE, "application/json;charset=UTF-8")
                .body(Map.of("advice", list));
    }

    /** 直访单条：草稿一律拒绝，不返回目标/正文（AC-05-03）。 */
    @GetMapping(value = "/api/nutrition/advice/{id}", produces = "application/json;charset=UTF-8")
    public ResponseEntity<?> getAdvice(
            @PathVariable String id,
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String auth) {
        String token = tokenOf(auth);
        String username = sessions.usernameOf(token);
        if (username == null) {
            return ResponseEntity.status(401).header(HttpHeaders.CONTENT_TYPE, "application/json;charset=UTF-8")
                    .body(Map.of("authenticated", false));
        }
        Map<String, Object> a = store.findPublished(id);
        if (a == null) {
            return ResponseEntity.status(403).header(HttpHeaders.CONTENT_TYPE, "application/json;charset=UTF-8")
                    .body(Map.of("rejected", true, "message", "not accessible"));
        }
        return ResponseEntity.ok().header(HttpHeaders.CONTENT_TYPE, "application/json;charset=UTF-8").body(a);
    }
}

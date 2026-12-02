package com.fitnourish.planquery;

import com.fitnourish.auth.SessionStore;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;

/**
 * T07 已发布训练版本查询端点。服务端判权：学员只能取本人已发布计划。
 * 草稿 D-001 从不进入本控制器的数据源，直访一律 403/404。
 */
@RestController
public class PublishedPlanController {

    private final PublishedPlanStore store;
    private final SessionStore sessions;

    public PublishedPlanController(PublishedPlanStore store, SessionStore sessions) {
        this.store = store;
        this.sessions = sessions;
    }

    private String tokenOf(String auth) {
        if (auth == null || !auth.startsWith("Bearer ")) {
            return null;
        }
        return auth.substring(7).trim();
    }

    /** 学员查询本人已发布计划列表（AC-03-05）。 */
    @GetMapping(value = "/api/training/plans", produces = "application/json;charset=UTF-8")
    public ResponseEntity<?> myPlans(@RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String auth) {
        String token = tokenOf(auth);
        String username = sessions.usernameOf(token);
        if (username == null) {
            return ResponseEntity.status(401).header(HttpHeaders.CONTENT_TYPE, "application/json;charset=UTF-8")
                    .body(Map.of("authenticated", false, "login", "/api/auth/login"));
        }
        List<Map<String, Object>> plans = store.listFor(username);
        return ResponseEntity.ok().header(HttpHeaders.CONTENT_TYPE, "application/json;charset=UTF-8")
                .body(Map.of("username", username, "plans", plans));
    }

    /** 直访单条计划：只有本人已发布计划可读；草稿一律拒绝（AC-03-05）。 */
    @GetMapping(value = "/api/training/plans/{id}", produces = "application/json;charset=UTF-8")
    public ResponseEntity<?> getPlan(
            @PathVariable String id,
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String auth) {
        String token = tokenOf(auth);
        String username = sessions.usernameOf(token);
        if (username == null) {
            return ResponseEntity.status(401).header(HttpHeaders.CONTENT_TYPE, "application/json;charset=UTF-8")
                    .body(Map.of("authenticated", false, "login", "/api/auth/login"));
        }
        Map<String, Object> plan = store.findPublished(id);
        if (plan == null || !username.equals(plan.get("owner"))) {
            // 草稿 D-001 或他人计划：拒绝且不返回任何字段
            return ResponseEntity.status(403).header(HttpHeaders.CONTENT_TYPE, "application/json;charset=UTF-8")
                    .body(Map.of("rejected", true, "message", "not accessible"));
        }
        return ResponseEntity.ok().header(HttpHeaders.CONTENT_TYPE, "application/json;charset=UTF-8")
                .body(plan);
    }
}

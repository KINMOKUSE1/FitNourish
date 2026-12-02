package com.fitnourish.progress;

import com.fitnourish.auth.SessionStore;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/** T12 进度视图端点：只读聚合，服务端判权，不回写。 */
@RestController
public class ProgressController {

    private final ProgressStore store;
    private final SessionStore sessions;

    public ProgressController(ProgressStore store, SessionStore sessions) {
        this.store = store;
        this.sessions = sessions;
    }

    private String tokenOf(String auth) {
        if (auth == null || !auth.startsWith("Bearer ")) return null;
        return auth.substring(7).trim();
    }

    private boolean authed(String auth) {
        return sessions.usernameOf(tokenOf(auth)) != null;
    }

    /** 完成率（AC-08-01）。 */
    @GetMapping(value = "/api/progress/completion/{planId}", produces = "application/json;charset=UTF-8")
    public ResponseEntity<?> completion(
            @PathVariable String planId,
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String auth) {
        if (!authed(auth)) {
            return ResponseEntity.status(401).header(HttpHeaders.CONTENT_TYPE, "application/json;charset=UTF-8")
                    .body(Map.of("authenticated", false));
        }
        Map<String, Object> data = store.completion(planId);
        if (data.isEmpty()) {
            return ResponseEntity.status(404).header(HttpHeaders.CONTENT_TYPE, "application/json;charset=UTF-8")
                    .body(Map.of("rejected", true));
        }
        return ResponseEntity.ok().header(HttpHeaders.CONTENT_TYPE, "application/json;charset=UTF-8").body(data);
    }

    /** 体重变化（AC-08-02）。 */
    @GetMapping(value = "/api/progress/weight-change", produces = "application/json;charset=UTF-8")
    public ResponseEntity<?> weightChange(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String auth) {
        if (!authed(auth)) {
            return ResponseEntity.status(401).header(HttpHeaders.CONTENT_TYPE, "application/json;charset=UTF-8")
                    .body(Map.of("authenticated", false));
        }
        return ResponseEntity.ok().header(HttpHeaders.CONTENT_TYPE, "application/json;charset=UTF-8")
                .body(store.weightChange());
    }

    /** 历史计划与反馈（AC-08-03 样例，只读）。 */
    @GetMapping(value = "/api/progress/history", produces = "application/json;charset=UTF-8")
    public ResponseEntity<?> history(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String auth) {
        if (!authed(auth)) {
            return ResponseEntity.status(401).header(HttpHeaders.CONTENT_TYPE, "application/json;charset=UTF-8")
                    .body(Map.of("authenticated", false));
        }
        return ResponseEntity.ok().header(HttpHeaders.CONTENT_TYPE, "application/json;charset=UTF-8")
                .body(Map.of("history", store.history()));
    }
}

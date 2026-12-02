package com.fitnourish.ainutrition;

import com.fitnourish.auth.SessionStore;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/** T09 AI 饮食草稿端点（替身）：教练触发生成草稿，学员不可见；失败转人工。 */
@RestController
public class AiNutritionDraftController {

    private final AiNutritionDraftStore store;
    private final SessionStore sessions;

    public AiNutritionDraftController(AiNutritionDraftStore store, SessionStore sessions) {
        this.store = store;
        this.sessions = sessions;
    }

    private String tokenOf(String auth) {
        if (auth == null || !auth.startsWith("Bearer ")) return null;
        return auth.substring(7).trim();
    }

    /** 请求 AI 生成饮食草稿（AC-05-02）。fail=true 模拟服务不可用（AC-05-04）。 */
    @PostMapping(value = "/api/nutrition/ai-drafts", produces = "application/json;charset=UTF-8")
    public ResponseEntity<?> generate(
            @RequestBody(required = false) Map<String, String> body,
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String auth) {
        String token = tokenOf(auth);
        if (!"教练".equals(sessions.roleOf(token))) {
            // 学员/无关角色触发：拒绝，零生成
            return ResponseEntity.status(403).header(HttpHeaders.CONTENT_TYPE, "application/json;charset=UTF-8")
                    .body(Map.of("rejected", true, "aiCalls", 0, "draftCreated", false));
        }
        boolean fail = body != null && "true".equalsIgnoreCase(body.get("simulateFailure"));
        if (fail) {
            // AC-05-04：明确失败提示、不产草稿、人工入口可用，且标明非真实生成成功
            return ResponseEntity.status(504).header(HttpHeaders.CONTENT_TYPE, "application/json;charset=UTF-8")
                    .body(Map.of("success", false, "message", "AI 服务不可用或超时，请稍后重试",
                            "draftCreated", false, "manualEntryAvailable", true,
                            "realGeneration", false));
        }
        AiNutritionDraftStore.Draft d = store.generateStub(sessions.usernameOf(token));
        return ResponseEntity.ok().header(HttpHeaders.CONTENT_TYPE, "application/json;charset=UTF-8")
                .body(Map.of("id", d.id, "status", d.status, "goal", d.goal,
                        "body", d.body, "mealExample", d.mealExample,
                        "source", d.source, "published", false));
    }

    /** 学员查草稿：服务端拒绝，零字段泄露（AC-05-02 学员查不到）。 */
    @GetMapping(value = "/api/nutrition/ai-drafts/{id}", produces = "application/json;charset=UTF-8")
    public ResponseEntity<?> getDraft(
            @PathVariable String id,
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String auth) {
        String token = tokenOf(auth);
        if (!"教练".equals(sessions.roleOf(token))) {
            return ResponseEntity.status(403).header(HttpHeaders.CONTENT_TYPE, "application/json;charset=UTF-8")
                    .body(Map.of("rejected", true, "message", "not accessible"));
        }
        Map<String, Object> d = store.view(id, sessions.usernameOf(token));
        if (d == null) {
            return ResponseEntity.status(404).header(HttpHeaders.CONTENT_TYPE, "application/json;charset=UTF-8")
                    .body(Map.of("rejected", true));
        }
        return ResponseEntity.ok().header(HttpHeaders.CONTENT_TYPE, "application/json;charset=UTF-8").body(d);
    }
}

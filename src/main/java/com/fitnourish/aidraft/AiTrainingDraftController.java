package com.fitnourish.aidraft;

import com.fitnourish.auth.SessionStore;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/**
 * T05 演示级 AI 训练草稿控制器：AC-04-01 / AC-04-04。
 * 用替身生成（固定样例），不真实调用 AI；S01/S04 门禁未过。
 * 权限在服务端：学员不可触发生成（AC-04-02）。
 */
@RestController
public class AiTrainingDraftController {

    private final DraftStore drafts;
    private final SessionStore sessions;

    public AiTrainingDraftController(DraftStore drafts, SessionStore sessions) {
        this.drafts = drafts;
        this.sessions = sessions;
    }

    /** AC-04-01: 教练为负责学员请求生成，后端发起一次生成并保存为 draft */
    @PostMapping("/api/coach/training-drafts/generate")
    public ResponseEntity<Map<String, Object>> generate(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String token,
            @RequestBody Map<String, Object> body) {
        String role = sessions.roleOf(tokenOf(token));
        if (!"教练".equals(role)) {
            return ResponseEntity.status(403).body(Map.of("error", "权限不足"));
        }
        // 替身 AI：固定样例返回五个字段；真实调用待 S01/S04 门禁通过后接入
        DraftStore.Draft d = drafts.save(
                (String) body.get("student"),
                "2026-12-08",
                "哑铃卧推",
                3, 10, "10kg"
        );
        return ResponseEntity.ok().body(Map.of(
                "id", d.id, "student", d.student, "status", d.status,
                "date", d.date, "exercise", d.exercise, "sets", d.sets,
                "reps", d.reps, "suggestedWeight", d.suggestedWeight,
                "source", "ai-stub"
        ));
    }

    /** AC-04-04: AI 失败/超时——明确提示、不产草稿、人工入口可用 */
    @PostMapping("/api/coach/training-drafts/generate-fail")
    public ResponseEntity<Map<String, Object>> generateFail(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String token,
            @RequestBody Map<String, Object> body) {
        String role = sessions.roleOf(tokenOf(token));
        if (!"教练".equals(role)) {
            return ResponseEntity.status(403).body(Map.of("error", "权限不足"));
        }
        // 替身：模拟 AI 服务不可用/超时——不产草稿、返回失败提示与人工入口
        return ResponseEntity.status(504).body(Map.of(
                "error", "AI 服务暂不可用或超时",
                "draftCreated", false,
                "manualEntryAvailable", true,
                "manualEntryUrl", "/api/coach/training-plans/manual"
        ));
    }

    /** AC-04-01: 学员直查草稿被拒（草稿对学员不可见） */
    @GetMapping("/api/training-drafts/{id}")
    public ResponseEntity<Map<String, Object>> getDraft(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String token,
            @PathVariable String id) {
        String role = sessions.roleOf(tokenOf(token));
        if ("学员".equals(role)) {
            return ResponseEntity.status(404).body(Map.of("error", "不存在"));
        }
        DraftStore.Draft d = drafts.find(id);
        if (d == null) {
            return ResponseEntity.status(404).body(Map.of("error", "不存在"));
        }
        return ResponseEntity.ok().body(Map.of("id", d.id, "status", d.status));
    }

    private String tokenOf(String token) {
        return token == null ? null : (token.startsWith("Bearer ") ? token.substring(7) : token);
    }
}
